import Matter from 'matter-js';
import { PHYSICS, LIMB_CONFIG, COLORS } from './constants';

export class Swimmer {
  public composite: Matter.Composite;
  public parts: { [key: string]: Matter.Body } = {};
  public joints: { [key: string]: Matter.Constraint } = {};

  constructor(x: number, y: number) {
    this.composite = Matter.Composite.create({ label: 'Swimmer' });
    this.createBody(x, y);
  }

  private createBody(x: number, y: number) {
    const { Bodies, Constraint, Composite } = Matter;

    // --- HORIZONTAL RAGDOLL ---
    // Torso (Horizontal: 80x30)
    const torso = Bodies.rectangle(x, y, 80, 30, {
      collisionFilter: { group: -1 },
      frictionAir: 0.05,
      render: { fillStyle: COLORS.TRUNKS }
    });
    this.parts.torso = torso;

    // Head (To the right of the torso)
    const head = Bodies.circle(x + 40 + LIMB_CONFIG.HEAD.r, y, LIMB_CONFIG.HEAD.r, {
      collisionFilter: { group: -1 },
      label: 'head',
      render: { fillStyle: COLORS.SKIN }
    });
    this.parts.head = head;

    const neck = Constraint.create({
      bodyA: torso,
      pointA: { x: 40, y: 0 },
      bodyB: head,
      pointB: { x: -LIMB_CONFIG.HEAD.r, y: 0 },
      stiffness: 0.8,
      length: 2,
      render: { visible: false }
    });

    // Arms (Attached near the head/shoulder area)
    // Upper Arm: 35x10 (Horizontal-ish)
    const lUpperArm = this.createLimb(x + 30, y - 20, 35, 10, COLORS.SKIN);
    const rUpperArm = this.createLimb(x + 30, y + 20, 35, 10, COLORS.SKIN);
    const lLowerArm = this.createLimb(x + 60, y - 20, 30, 8, COLORS.SKIN);
    const rLowerArm = this.createLimb(x + 60, y + 20, 30, 8, COLORS.SKIN);

    this.parts.lUpperArm = lUpperArm;
    this.parts.rUpperArm = rUpperArm;
    this.parts.lLowerArm = lLowerArm;
    this.parts.rLowerArm = rLowerArm;

    // Legs (Attached at the back)
    // Upper Leg: 45x15
    const lUpperLeg = this.createLimb(x - 50, y - 10, 45, 15, COLORS.SKIN);
    const rUpperLeg = this.createLimb(x - 50, y + 10, 45, 15, COLORS.SKIN);
    const lLowerLeg = this.createLimb(x - 90, y - 10, 40, 12, COLORS.SKIN);
    const rLowerLeg = this.createLimb(x - 90, y + 10, 40, 12, COLORS.SKIN);

    this.parts.lUpperLeg = lUpperLeg;
    this.parts.rUpperLeg = rUpperLeg;
    this.parts.lLowerLeg = lLowerLeg;
    this.parts.rLowerLeg = rLowerLeg;

    // Constraints
    this.joints.lShoulder = this.attach(torso, lUpperArm, { x: 30, y: -10 }, { x: -15, y: 0 });
    this.joints.rShoulder = this.attach(torso, rUpperArm, { x: 30, y: 10 }, { x: -15, y: 0 });
    this.joints.lElbow = this.attach(lUpperArm, lLowerArm, { x: 15, y: 0 }, { x: -15, y: 0 });
    this.joints.rElbow = this.attach(rUpperArm, rLowerArm, { x: 15, y: 0 }, { x: -15, y: 0 });

    this.joints.lHip = this.attach(torso, lUpperLeg, { x: -35, y: -8 }, { x: 20, y: 0 });
    this.joints.rHip = this.attach(torso, rUpperLeg, { x: -35, y: 8 }, { x: 20, y: 0 });
    this.joints.lKnee = this.attach(lUpperLeg, lLowerLeg, { x: -20, y: 0 }, { x: 18, y: 0 });
    this.joints.rKnee = this.attach(rUpperLeg, rLowerLeg, { x: -20, y: 0 }, { x: 18, y: 0 });

    Composite.add(this.composite, [
      torso, head, neck,
      lUpperArm, rUpperArm, lLowerArm, rLowerArm,
      lUpperLeg, rUpperLeg, lLowerLeg, rLowerLeg,
      ...Object.values(this.joints)
    ]);
  }

  private createLimb(x: number, y: number, w: number, h: number, color: string) {
    return Matter.Bodies.rectangle(x, y, w, h, {
      collisionFilter: { group: -1 },
      frictionAir: 0.1,
      render: { fillStyle: color }
    });
  }

  private attach(bodyA: Matter.Body, bodyB: Matter.Body, pointA: { x: number, y: number }, pointB: { x: number, y: number }) {
    return Matter.Constraint.create({
      bodyA,
      pointA,
      bodyB,
      pointB,
      stiffness: 0.2, // Lowered for more "fluid" feel
      length: 2,
      render: { visible: true, strokeStyle: 'rgba(255,255,255,0.1)', lineWidth: 1 }
    });
  }

  public applyAction(jointName: string, direction: number, multiplier: number = 1.0) {
    const joint = this.joints[jointName];
    if (!joint) return;

    const bodyB = joint.bodyB!;
    const isLeg = jointName.includes('Hip') || jointName.includes('Knee');
    
    const forceMagnitude = PHYSICS.STAKE_STRENGTH * multiplier;
    const angle = bodyB.angle;
    
    // specialized thrust
    let force;
    if (isLeg) {
      // Legs: Primarily vertical thrust to stay afloat
      // Pushing "down" relative to limb angle creates "up" buoyancy
      force = {
        x: Math.cos(angle + Math.PI / 2) * forceMagnitude * direction * 0.5,
        y: Math.sin(angle + Math.PI / 2) * forceMagnitude * direction * 2.0 // Stronger Y
      };
    } else {
      // Arms: Primarily horizontal thrust to swim forward
      force = {
        x: Math.cos(angle + Math.PI / 2) * forceMagnitude * direction * 2.0, // Stronger X
        y: Math.sin(angle + Math.PI / 2) * forceMagnitude * direction * 0.5
      };
    }

    Matter.Body.applyForce(bodyB, bodyB.position, force);
  }
}
