import Matter from 'matter-js';
import { Swimmer } from './ragdoll';
import { WaterSystem } from './water';
import { PHYSICS } from './constants';

const { Engine, Render, Runner, Composite, Events } = Matter;

class Game {
  private engine: Matter.Engine;
  private render: Matter.Render;
  private runner: Matter.Runner;
  private swimmer: Swimmer;
  private water: WaterSystem;
  
  private lungsFull: boolean = false;
  private frameCount: number = 0;
  private oxygen: number = PHYSICS.OXYGEN_MAX;
  private distance: number = 0;
  private isGameOver: boolean = false;
  private startX: number = 400;

  // Rhythm/Sequence State
  private armSequence: string[] = ['q', 'e', 'w', 'r'];
  private legSequence: string[] = ['i', 'p', 'o', '['];
  private armIndex: number = 0;
  private legIndex: number = 0;
  private lastInputTime: number = 0;
  private startTime: number = 0;
  private finishTime: number | null = null;

  private keys: Set<string> = new Set();

  constructor() {
    this.engine = Engine.create();
    this.engine.gravity.y = 0; 

    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.render = Render.create({
      canvas: canvas,
      engine: this.engine,
      options: {
        width: window.innerWidth,
        height: window.innerHeight,
        wireframes: false,
        background: 'transparent',
        hasBounds: true
      }
    });

    this.swimmer = new Swimmer(this.startX, 400);
    this.water = new WaterSystem(this.engine);

    Composite.add(this.engine.world, [this.swimmer.composite]);

    this.runner = Runner.create();
    
    this.initEvents();
    this.start();
  }

  private initEvents() {
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (!this.keys.has(key)) {
        this.processRhythm(key);
      }
      this.keys.add(key);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    
    document.getElementById('restart-btn')?.addEventListener('click', () => {
      location.reload();
    });

    Events.on(this.engine, 'beforeUpdate', () => {
      this.handleInput();
      this.updatePhysics();
    });

    Events.on(this.runner, 'afterUpdate', () => {
      this.updateUI();
    });
  }

  private processRhythm(key: string) {
    if (this.isGameOver || this.finishTime) return;
    
    // Start timer on first move
    if (this.startTime === 0 && (this.armSequence.includes(key) || this.legSequence.includes(key))) {
      this.startTime = Date.now();
    }

    const now = Date.now();
    const timeDelta = now - this.lastInputTime;
    let timingMultiplier = 1.0;
    
    // Bonus for rhythm (between 200ms and 600ms)
    if (timeDelta > 200 && timeDelta < PHYSICS.COMBO_WINDOW) {
      timingMultiplier = 2.0;
    }
    this.lastInputTime = now;

    // Arm Sequence Logic
    if (key === this.armSequence[this.armIndex]) {
      // Map index to limb actions
      const jointNames = ['lShoulder', 'rShoulder', 'lElbow', 'rElbow'];
      this.swimmer.applyAction(jointNames[this.armIndex], 1, timingMultiplier);
      this.armIndex = (this.armIndex + 1) % this.armSequence.length;
    } 
    // Leg Sequence Logic
    else if (key === this.legSequence[this.legIndex]) {
      const jointNames = ['lHip', 'rHip', 'lKnee', 'rKnee'];
      this.swimmer.applyAction(jointNames[this.legIndex], 1, timingMultiplier);
      this.legIndex = (this.legIndex + 1) % this.legSequence.length;
    }
  }

  private handleInput() {
    if (this.isGameOver || this.finishTime) return;
    this.frameCount++;

    // Breathing
    const head = this.swimmer.parts.head;
    const isHeadAboveWater = head.position.y < PHYSICS.WATER_LEVEL;

    if (this.keys.has('t')) {
      if (isHeadAboveWater && !this.lungsFull) {
        this.oxygen = Math.min(PHYSICS.OXYGEN_MAX, this.oxygen + PHYSICS.OXYGEN_RECOVERY * 10);
        this.lungsFull = true;
      }
      this.water.setBuoyancy(this.lungsFull ? 1 : 0.4);
    } else if (this.keys.has('u')) {
      this.lungsFull = false;
      this.water.setBuoyancy(0);
    } else {
      this.water.setBuoyancy(this.lungsFull ? 0.6 : 0.1);
    }

    // Oxygen depletion
    if (this.frameCount > 60) {
      this.oxygen -= PHYSICS.OXYGEN_CONSUMPTION;
      if (this.oxygen <= 0) this.gameOver();
    }

    // Check Finish
    if (this.distance >= PHYSICS.RACE_GOAL && !this.finishTime) {
      this.finishTime = (Date.now() - this.startTime) / 1000;
      this.victory();
    }
  }

  private updatePhysics() {
    const bodies = Composite.allBodies(this.swimmer.composite);
    this.water.update(bodies);

    this.distance = (this.swimmer.parts.torso.position.x - this.startX) / 50;
    
    // Camera follow
    const torsoPos = this.swimmer.parts.torso.position;
    if (!isNaN(torsoPos.x) && !isNaN(torsoPos.y)) {
      const width = window.innerWidth;
      const height = window.innerHeight;
      Render.lookAt(this.render, {
        min: { x: torsoPos.x - width / 2, y: torsoPos.y - height / 2 },
        max: { x: torsoPos.x + width / 2, y: torsoPos.y + height / 2 }
      });
    }

    // Custom background drawing
    const ctx = this.render.context;
    if (ctx) {
      const bounds = this.render.bounds;
      const screenWaterY = PHYSICS.WATER_LEVEL - bounds.min.y;
      const width = window.innerWidth;
      const height = window.innerHeight;

      ctx.fillStyle = '#0a1a2f'; 
      ctx.fillRect(0, 0, width, screenWaterY);
      ctx.fillStyle = 'rgba(0, 100, 200, 0.4)';
      ctx.fillRect(0, screenWaterY, width, height - screenWaterY);

      ctx.beginPath();
      ctx.moveTo(0, screenWaterY);
      ctx.lineTo(width, screenWaterY);
      ctx.strokeStyle = '#00d4ff';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Lane line
      const laneSpacing = 150;
      const offsetX = (bounds.min.x % laneSpacing);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      for (let x = -offsetX; x < width; x += laneSpacing) {
        ctx.beginPath();
        ctx.moveTo(x, screenWaterY);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
    }
  }

  private updateUI() {
    const oxyBar = document.getElementById('oxygen-bar');
    const distVal = document.getElementById('dist-val');
    const timeVal = document.getElementById('time-val');
    const nextArm = document.getElementById('next-arm-key');
    const nextLeg = document.getElementById('next-leg-key');
    
    if (oxyBar) {
      const oxyPercent = (this.oxygen / PHYSICS.OXYGEN_MAX) * 100;
      oxyBar.style.width = `${Math.max(0, oxyPercent)}%`;
      if (oxyPercent < 30) oxyBar.classList.add('low');
      else oxyBar.classList.remove('low');
    }

    if (distVal) distVal.innerText = Math.max(0, this.distance).toFixed(1);

    if (timeVal && this.startTime !== 0 && !this.finishTime) {
      const elapsed = (Date.now() - this.startTime) / 1000;
      timeVal.innerText = elapsed.toFixed(2);
    }

    if (nextArm) nextArm.innerText = this.armSequence[this.armIndex].toUpperCase();
    if (nextLeg) nextLeg.innerText = this.legSequence[this.legIndex].toUpperCase();
  }

  private victory() {
    const gameOverScreen = document.getElementById('game-over');
    if (!gameOverScreen) return;
    const header = gameOverScreen.querySelector('h1');
    if (header) header.innerText = "FINISH!";
    const p = gameOverScreen.querySelector('p');
    if (p) p.innerHTML = `You completed 100m in <strong>${this.finishTime?.toFixed(2)}</strong> seconds!`;
    gameOverScreen.classList.add('visible');
  }

  private gameOver() {
    if (this.isGameOver || this.finishTime) return;
    this.isGameOver = true;
    const gameOverScreen = document.getElementById('game-over');
    if (gameOverScreen) gameOverScreen.classList.add('visible');
  }

  private start() {
    Render.run(this.render);
    Runner.run(this.runner, this.engine);
  }
}

new Game();
