import Matter from 'matter-js';
import { PHYSICS } from './constants';

export class WaterSystem {
  private engine: Matter.Engine;
  public buoyancyFactor: number = PHYSICS.BUOYANCY_FACTOR_MIN;

  constructor(engine: Matter.Engine) {
    this.engine = engine;
  }

  public update(bodies: Matter.Body[]) {
    bodies.forEach(body => {
      // 1. Buoyancy
      // Upward force proportional to volume (approximated by mass) and depth
      // Only apply if below water level
      let buoyancyForce = 0;
      if (body.position.y > PHYSICS.WATER_LEVEL) {
        buoyancyForce = -body.mass * PHYSICS.GRAVITY * (1 + this.buoyancyFactor * 10);
      }
      
      // Safety Clamp
      buoyancyForce = Math.max(-1, Math.min(1, buoyancyForce));
      
      // 2. Drag (Fluid Resistance)
      // Force proportional to velocity squared
      const velocity = body.velocity;
      const speed = Math.sqrt(velocity.x * velocity.x + velocity.y * velocity.y);
      const dragFactor = (body.position.y > PHYSICS.WATER_LEVEL) ? PHYSICS.WATER_DENSITY : PHYSICS.AIR_DENSITY;
      let dragMagnitude = PHYSICS.DRAG_COEFFICIENT * dragFactor * speed * speed;
      
      // Safety Clamp drag
      dragMagnitude = Math.min(0.5, dragMagnitude);
      
      const dragForce = {
        x: -velocity.x * (dragMagnitude / (speed || 1)),
        y: -velocity.y * (dragMagnitude / (speed || 1))
      };

      Matter.Body.applyForce(body, body.position, {
        x: dragForce.x,
        y: buoyancyForce * 0.1 + dragForce.y
      });
      
      // Artificial gravity for head when in air
      if (body.label === 'head' && body.position.y < PHYSICS.WATER_LEVEL) {
        Matter.Body.applyForce(body, body.position, { x: 0, y: 0.02 });
      }
    });
  }

  public setBuoyancy(ratio: number) {
    this.buoyancyFactor = PHYSICS.BUOYANCY_FACTOR_MIN + (PHYSICS.BUOYANCY_FACTOR_MAX - PHYSICS.BUOYANCY_FACTOR_MIN) * ratio;
  }
}
