import * as THREE from 'three';
import {
  GRAVITY,
  FRICTION,
  RESTITUTION,
  TABLE,
  REST_THRESHOLD,
  JUMP
} from '../utils/Constants.js';

export class PhysicsEngine {
  constructor(balls, table, onSound = null) {
    this.balls = balls;
    this.table = table;
    this.onSound = onSound;
    this.soundCooldowns = new Map();
    this.pendingSounds = new Map();

    const margin = 0.018;
    this.bounds = {
      minX: -TABLE.WIDTH / 2 + margin,
      maxX: TABLE.WIDTH / 2 - margin,
      minZ: -TABLE.LENGTH / 2 + margin,
      maxZ: TABLE.LENGTH / 2 - margin
    };
  }


  emitSound(type, intensity, ball, key, cooldown = 45, extra = {}) {
    if (!this.onSound) return;

    const now = performance.now();
    const lastTime = this.soundCooldowns.get(key) || -Infinity;
    if (now - lastTime < cooldown) return;
    this.soundCooldowns.set(key, now);

    const pan = ball
      ? THREE.MathUtils.clamp(ball.position.x / (TABLE.WIDTH / 2), -1, 1)
      : 0;

    const event = {
      type,
      intensity: THREE.MathUtils.clamp(intensity, 0.05, 1),
      pan,
      ...extra
    };

    // نرسل أعلى صوت من كل نوع مرة واحدة فقط في خطوة الرسم.
    // هذا يمنع إنشاء عشرات عقد Web Audio أثناء تكسيرة البداية.
    const previous = this.pendingSounds.get(type);
    if (!previous || event.intensity > previous.intensity) {
      this.pendingSounds.set(type, event);
    }
  }

  flushSounds() {
    if (!this.onSound || this.pendingSounds.size === 0) return;
    for (const event of this.pendingSounds.values()) {
      this.onSound(event);
    }
    this.pendingSounds.clear();
  }

  update(dt) {
    this.pendingSounds.clear();

    // ثماني خطوات ثابتة كافية لتصادمات الكرات والقفز، وأخف على الجهاز.
    const subSteps = 8;
    const subDt = dt / subSteps;

    for (let step = 0; step < subSteps; step++) {
      for (const ball of this.balls) {
        if (ball.isResting || ball.isPocketed || ball.isFalling) continue;
        this.applyForces(ball, subDt);
      }

      for (const ball of this.balls) {
        if (ball.isResting || ball.isPocketed || ball.isFalling) continue;
        ball.integrate(subDt);
        this.resolveTableSurface(ball);
      }

      // التصادم هنا ثلاثي الأبعاد فعلياً؛ الكرة القافزة تستطيع المرور فوق كرة أخرى.
      this.solveBallCollisions();

      for (const ball of this.balls) {
        if (ball.isPocketed || ball.isFalling) continue;

        if (this.checkPockets(ball)) continue;
        this.checkTableCollisions(ball);
        this.checkPockets(ball);
        this.resolveTableSurface(ball);
      }

      for (const ball of this.balls) {
        if (ball.isFalling) ball.updateFall(subDt);
      }
    }

    for (const ball of this.balls) {
      if (!ball.isFalling) ball.checkRestState();
    }

    this.flushSounds();
  }

  isGrounded(ball) {
    return (
      ball.position.y <= ball.radius + JUMP.GROUND_EPSILON &&
      ball.velocity.y <= REST_THRESHOLD.VERTICAL
    );
  }

  applyForces(ball, dt) {
    if (ball.isPocketed || ball.isFalling) return;

    ball.acceleration.set(0, 0, 0);
    ball.angularAcceleration.set(0, 0, 0);

    if (!this.isGrounded(ball)) {
      // في الهواء: جاذبية ومقاومة هواء بسيطة، ولا يوجد احتكاك لباد.
      ball.isAirborne = true;
      ball.acceleration.y = -GRAVITY;
      ball.acceleration.addScaledVector(ball.velocity, -FRICTION.AIR_DRAG);
      ball.angularVelocity.multiplyScalar(Math.exp(-FRICTION.AIR_SPIN_DAMPING * dt));
      return;
    }

    ball.isAirborne = false;
    ball.position.y = ball.radius;
    if (ball.velocity.y < 0) ball.velocity.y = 0;

    const slipVelocity = ball.getSlipVelocity();
    const slipSpeed = slipVelocity.length();

    if (slipSpeed > 0.01) {
      const frictionForce = slipVelocity
        .clone()
        .normalize()
        .multiplyScalar(-FRICTION.KINETIC * ball.mass * GRAVITY);

      ball.acceleration.addScaledVector(frictionForce, 1 / ball.mass);

      const contactRadius = new THREE.Vector3(0, -ball.radius, 0);
      const torque = new THREE.Vector3().crossVectors(contactRadius, frictionForce);
      ball.angularAcceleration.copy(torque).divideScalar(ball.inertia);
      ball.isSliding = true;
    } else {
      ball.isSliding = false;

      const horizontalVelocity = new THREE.Vector3(ball.velocity.x, 0, ball.velocity.z);
      const speed = horizontalVelocity.length();

      if (speed > 0) {
        const newSpeed = Math.max(0, speed - FRICTION.ROLLING * GRAVITY * dt);
        if (newSpeed === 0) {
          ball.velocity.x = 0;
          ball.velocity.z = 0;
          ball.angularVelocity.set(0, 0, 0);
        } else {
          horizontalVelocity.normalize().multiplyScalar(newSpeed);
          ball.velocity.x = horizontalVelocity.x;
          ball.velocity.z = horizontalVelocity.z;
          ball.angularVelocity.set(
            ball.velocity.z / ball.radius,
            ball.angularVelocity.y,
            -ball.velocity.x / ball.radius
          );
        }
      }
    }

    const horizontalSpeed = Math.hypot(ball.velocity.x, ball.velocity.z);
    if (horizontalSpeed < REST_THRESHOLD.VELOCITY * 4) {
      ball.angularVelocity.multiplyScalar(Math.exp(-FRICTION.SPIN_DAMPING * dt));
    }

    if (
      horizontalSpeed < REST_THRESHOLD.VELOCITY &&
      Math.abs(ball.velocity.y) < REST_THRESHOLD.VERTICAL &&
      ball.angularVelocity.length() < REST_THRESHOLD.ANGULAR
    ) {
      ball.velocity.set(0, 0, 0);
      ball.angularVelocity.set(0, 0, 0);
    }
  }

  resolveTableSurface(ball) {
    if (ball.isPocketed || ball.isFalling) return;

    if (ball.position.y >= ball.radius) {
      ball.isAirborne = ball.position.y > ball.radius + JUMP.GROUND_EPSILON || ball.velocity.y > 0.05;
      return;
    }

    ball.position.y = ball.radius;

    if (ball.velocity.y < 0) {
      const impactSpeed = -ball.velocity.y;

      if (impactSpeed > JUMP.LANDING_STOP_SPEED) {
        this.emitSound(
          'landing',
          Math.min(1, impactSpeed / 3.2),
          ball,
          `landing-${ball.id}`,
          120,
          { volume: Math.min(0.58, 0.16 + impactSpeed * 0.11), rate: 0.95 + Math.random() * 0.08 }
        );
        ball.velocity.y = impactSpeed * RESTITUTION.TABLE;
        ball.velocity.x *= 0.975;
        ball.velocity.z *= 0.975;
        ball.angularVelocity.multiplyScalar(0.94);
        ball.isAirborne = true;
      } else {
        ball.velocity.y = 0;
        ball.isAirborne = false;
      }
    } else {
      ball.velocity.y = 0;
      ball.isAirborne = false;
    }
  }

  solveBallCollisions() {
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i];
        const b = this.balls[j];
        if (a.isPocketed || b.isPocketed || a.isFalling || b.isFalling) continue;

        const delta = b.position.clone().sub(a.position);
        const distance = delta.length();
        const minDistance = a.radius + b.radius;
        if (distance >= minDistance || distance < 0.000001) continue;

        const normal = delta.normalize();
        this.resolveBallCollision(a, b, normal, distance, minDistance);
      }
    }
  }

  resolveBallCollision(a, b, normal, distance, minDistance) {
    const overlap = minDistance - distance;
    const inverseMassA = 1 / a.mass;
    const inverseMassB = 1 / b.mass;
    const inverseMassSum = inverseMassA + inverseMassB;

    if (overlap > 0) {
      const correctionMagnitude = overlap / inverseMassSum;
      a.position.addScaledVector(normal, -correctionMagnitude * inverseMassA);
      b.position.addScaledVector(normal, correctionMagnitude * inverseMassB);
    }

    const relativeVelocity = b.velocity.clone().sub(a.velocity);
    const velocityAlongNormal = relativeVelocity.dot(normal);
    if (velocityAlongNormal > 0) return;

    const impulseMagnitude = -(1 + RESTITUTION.BALL_BALL) * velocityAlongNormal / inverseMassSum;
    const impulse = normal.clone().multiplyScalar(impulseMagnitude);

    a.velocity.addScaledVector(impulse, -inverseMassA);
    b.velocity.addScaledVector(impulse, inverseMassB);

    const impactSpeed = Math.abs(velocityAlongNormal);
    if (impactSpeed > 0.12) {
      const leftId = Math.min(a.id, b.id);
      const rightId = Math.max(a.id, b.id);
      this.emitSound(
        'ball',
        Math.min(1, impactSpeed / 3.8),
        a,
        `ball-${leftId}-${rightId}`,
        72,
        { volume: Math.min(0.72, 0.14 + impactSpeed * 0.18), rate: 0.94 + Math.random() * 0.14 }
      );
    }

    a.isResting = false;
    b.isResting = false;

    if (Math.abs(a.velocity.y) > REST_THRESHOLD.VERTICAL) a.isAirborne = true;
    if (Math.abs(b.velocity.y) > REST_THRESHOLD.VERTICAL) b.isAirborne = true;
  }

  isInsideRailOpening(ball, axis) {
    const halfW = TABLE.WIDTH / 2;
    const halfL = TABLE.LENGTH / 2;
    const extra = ball.radius * 0.65;

    if (axis === 'x') {
      return Math.abs(ball.position.z) >= halfL - TABLE.CORNER_OPENING / 2 - extra;
    }

    const atCorner = Math.abs(ball.position.x) >= halfW - TABLE.CORNER_OPENING / 2 - extra;
    const atSidePocket = Math.abs(ball.position.x) <= TABLE.SIDE_OPENING / 2 + extra;
    return atCorner || atSidePocket;
  }

  checkTableCollisions(ball) {
    const e = RESTITUTION.CUSHION;
    const r = ball.radius;
    const { minX, maxX, minZ, maxZ } = this.bounds;

    if (ball.position.x - r < minX && !this.isInsideRailOpening(ball, 'x')) {
      ball.position.x = minX + r;
      if (ball.velocity.x < 0) {
        const speed = Math.abs(ball.velocity.x);
        ball.velocity.x *= -e;
        this.emitSound('cushion', Math.min(1, speed / 4), ball, `rail-x-min-${ball.id}`, 70, { volume: Math.min(0.55, 0.12 + speed * 0.12) });
      }
    }

    if (ball.position.x + r > maxX && !this.isInsideRailOpening(ball, 'x')) {
      ball.position.x = maxX - r;
      if (ball.velocity.x > 0) {
        const speed = Math.abs(ball.velocity.x);
        ball.velocity.x *= -e;
        this.emitSound('cushion', Math.min(1, speed / 4), ball, `rail-x-max-${ball.id}`, 70, { volume: Math.min(0.55, 0.12 + speed * 0.12) });
      }
    }

    if (ball.position.z - r < minZ && !this.isInsideRailOpening(ball, 'z')) {
      ball.position.z = minZ + r;
      if (ball.velocity.z < 0) {
        const speed = Math.abs(ball.velocity.z);
        ball.velocity.z *= -e;
        this.emitSound('cushion', Math.min(1, speed / 4), ball, `rail-z-min-${ball.id}`, 70, { volume: Math.min(0.55, 0.12 + speed * 0.12) });
      }
    }

    if (ball.position.z + r > maxZ && !this.isInsideRailOpening(ball, 'z')) {
      ball.position.z = maxZ - r;
      if (ball.velocity.z > 0) {
        const speed = Math.abs(ball.velocity.z);
        ball.velocity.z *= -e;
        this.emitSound('cushion', Math.min(1, speed / 4), ball, `rail-z-max-${ball.id}`, 70, { volume: Math.min(0.55, 0.12 + speed * 0.12) });
      }
    }
  }

  checkPockets(ball) {
    if (ball.isPocketed || ball.isFalling) return true;

    // الكرة القافزة لا تُحتسب داخل الجيب إلا عندما تهبط قرب سطح الطاولة.
    if (ball.position.y > ball.radius * JUMP.POCKET_MAX_HEIGHT_FACTOR) return false;

    for (const pocket of this.table.pockets) {
      const toPocket = pocket.position.clone().sub(ball.position);
      toPocket.y = 0;
      const distance = toPocket.length();
      const captureRadius = pocket.radius + ball.radius * (pocket.type === 'corner' ? 0.62 : 0.48);

      if (distance <= captureRadius) {
        const horizontalSpeed = Math.hypot(ball.velocity.x, ball.velocity.z);
        this.emitSound(
          'pocket',
          Math.min(1, 0.35 + horizontalSpeed / 3.5),
          ball,
          `pocket-${ball.id}`,
          500,
          { volume: Math.min(0.78, 0.38 + horizontalSpeed * 0.10), rate: 0.92 + Math.random() * 0.10 }
        );
        ball.pocket(pocket.position);
        return true;
      }

      const funnelRadius = captureRadius * 1.38;
      const horizontalSpeedSq = ball.velocity.x ** 2 + ball.velocity.z ** 2;
      if (distance < funnelRadius && horizontalSpeedSq > 0.0001) {
        const towardPocket = toPocket.normalize();
        const horizontalVelocity = new THREE.Vector3(ball.velocity.x, 0, ball.velocity.z);
        const speed = horizontalVelocity.length();
        const velocityDirection = horizontalVelocity.normalize();

        if (velocityDirection.dot(towardPocket) > -0.15) {
          const guided = towardPocket.multiplyScalar(speed);
          ball.velocity.x = THREE.MathUtils.lerp(ball.velocity.x, guided.x, 0.045);
          ball.velocity.z = THREE.MathUtils.lerp(ball.velocity.z, guided.z, 0.045);
        }
      }
    }

    return false;
  }

  isSystemAtRest() {
    return this.balls.every((ball) => {
      // السقوط جزء من الضربة؛ لا ننهي الدور قبل انتهاء أنيميشن الجيب
      // وتسجيل الكرة السوداء أو البيضاء بشكل صحيح.
      if (ball.isFalling) return false;
      if (ball.isPocketed) return true;
      return (
        !ball.isAirborne &&
        ball.position.y <= ball.radius + JUMP.GROUND_EPSILON &&
        Math.hypot(ball.velocity.x, ball.velocity.z) < REST_THRESHOLD.VELOCITY &&
        Math.abs(ball.velocity.y) < REST_THRESHOLD.VERTICAL &&
        ball.angularVelocity.length() < REST_THRESHOLD.ANGULAR
      );
    });
  }
}
