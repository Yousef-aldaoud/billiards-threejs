import * as THREE from 'three';
import { TABLE, JUMP } from '../utils/Constants.js';

export class Cue {
  constructor(scene, camera, onStrike = null) {
    this.scene = scene;
    this.camera = camera;
    this.onStrike = onStrike;

    this.mesh = null;
    this.tip = null;
    this.aimDirection = new THREE.Vector3(0, 0, 1);
    this.power = 0;
    this.maxPower = 0.8;
    this.minPower = 0.02;
    this.isCharging = false;
    this.isStriking = false;
    this.strikeProgress = 0;
    this.targetBall = null;
    this.isVisible = false;
    this.hasStruck = false;
    this.enabled = true;

    this.shotMode = 'normal';
    this.shotElevationDeg = JUMP.DEFAULT_ANGLE_DEG;

    this.cueLength = 1.45;
    this.idleGap = 0.075;
    this.maxPullback = 0.42;
    this.contactProgress = 0.54;
    this.baseElevation = THREE.MathUtils.degToRad(2);
    this.currentElevation = this.baseElevation;

    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.cueAxis = new THREE.Vector3();
    this.tipEnd = new THREE.Vector3();

    this.createCue();
    this.setupControls();
  }

  createCue() {
    const geometry = new THREE.CylinderGeometry(0.009, 0.014, this.cueLength, 20);
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xd8a564,
      roughness: 0.34,
      metalness: 0.03,
      clearcoat: 0.35
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.visible = false;
    this.mesh.castShadow = true;
    this.scene.add(this.mesh);

    const gripGeo = new THREE.CylinderGeometry(0.0146, 0.0152, 0.38, 20);
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x3a2718, roughness: 0.55 });
    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.y = -this.cueLength / 2 + 0.19;
    this.mesh.add(grip);

    const tipGeo = new THREE.CylinderGeometry(0.0105, 0.0105, 0.05, 18);
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x3e78d6, roughness: 0.7 });
    this.tip = new THREE.Mesh(tipGeo, tipMat);
    this.tip.position.y = this.cueLength / 2 - 0.025;
    this.mesh.add(this.tip);
  }

  setupControls() {
    window.addEventListener('mousemove', (event) => this.onMouseMove(event));
    window.addEventListener('mousedown', (event) => this.onMouseDown(event));
    window.addEventListener('mouseup', (event) => this.onMouseUp(event));
  }

  isUiEvent(event) {
    return Boolean(event.target?.closest?.('button, input, select, #settings, #game-over'));
  }

  onMouseMove(event) {
    if (
      !this.enabled ||
      !this.targetBall ||
      this.targetBall.isPocketed ||
      this.targetBall.isFalling ||
      !this.isVisible ||
      this.isStriking
    ) return;

    this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.camera);

    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const target = new THREE.Vector3();
    const intersection = this.raycaster.ray.intersectPlane(plane, target);
    if (!intersection) return;

    const dx = target.x - this.targetBall.position.x;
    const dz = target.z - this.targetBall.position.z;
    const length = Math.hypot(dx, dz);

    if (length > 0.001) {
      this.aimDirection.set(-dx / length, 0, -dz / length);
      this.updateCuePosition();
    }
  }

  onMouseDown(event) {
    if (this.isUiEvent(event)) return;
    if (
      !this.enabled ||
      event.button !== 0 ||
      !this.targetBall ||
      this.targetBall.isPocketed ||
      this.targetBall.isFalling ||
      this.isStriking
    ) return;

    const isStopped = (
      !this.targetBall.isAirborne &&
      (this.targetBall.velocity.lengthSq() < 0.001 || this.targetBall.isResting)
    );
    if (!isStopped) return;

    this.isVisible = true;
    this.isCharging = true;
    this.power = this.minPower;
    this.updateCuePosition();
  }

  onMouseUp(event) {
    if (
      event.button !== 0 ||
      !this.isCharging ||
      !this.targetBall ||
      this.targetBall.isPocketed ||
      this.targetBall.isFalling ||
      this.isStriking
    ) return;
    this.isCharging = false;
    this.isStriking = true;
    this.strikeProgress = 0;
    this.hasStruck = false;
  }

  getAutomaticRailElevation() {
    if (!this.targetBall) return this.baseElevation;

    const ballPos = this.targetBall.position;
    const backDirection = this.aimDirection.clone().negate();
    const halfWidth = TABLE.WIDTH / 2;
    const halfLength = TABLE.LENGTH / 2;
    const distances = [];

    if (Math.abs(backDirection.x) > 0.0001) {
      const railX = backDirection.x > 0 ? halfWidth : -halfWidth;
      const distance = (railX - ballPos.x) / backDirection.x;
      if (distance > 0) distances.push(distance);
    }

    if (Math.abs(backDirection.z) > 0.0001) {
      const railZ = backDirection.z > 0 ? halfLength : -halfLength;
      const distance = (railZ - ballPos.z) / backDirection.z;
      if (distance > 0) distances.push(distance);
    }

    const distanceToRail = distances.length ? Math.min(...distances) : this.cueLength;
    // يجب أن يمر خط العصا فوق أعلى الحافة الخشبية، وليس فقط فوق اللباد.
    // نضيف سماكة رأس العصا وهامش أمان صغير حتى لا تدخل العصا داخل الخشب.
    const contactHeight = this.shotMode === 'jump' ? this.targetBall.radius * 0.28 : 0;
    const contactY = ballPos.y + contactHeight;
    const requiredHeight = TABLE.RAIL_HEIGHT + 0.04;
    const requiredAngle = Math.atan2(
      Math.max(0, requiredHeight - contactY),
      Math.max(0.018, distanceToRail)
    );

    const nearRailFactor = THREE.MathUtils.clamp(1 - distanceToRail / 0.50, 0, 1);
    const assistedAngle = THREE.MathUtils.degToRad(4) * nearRailFactor;

    return THREE.MathUtils.clamp(
      Math.max(this.baseElevation, requiredAngle + assistedAngle),
      this.baseElevation,
      THREE.MathUtils.degToRad(76)
    );
  }

  getElevation() {
    const selectedElevation = this.shotMode === 'jump'
      ? THREE.MathUtils.degToRad(this.shotElevationDeg)
      : this.baseElevation;

    return Math.max(selectedElevation, this.getAutomaticRailElevation());
  }

  getGap() {
    if (this.isStriking) {
      const progress = this.strikeProgress;
      if (progress < 0.28) {
        return this.idleGap + this.maxPullback * (progress / 0.28);
      }
      if (progress < this.contactProgress) {
        const t = (progress - 0.28) / (this.contactProgress - 0.28);
        return this.idleGap + this.maxPullback * (1 - t);
      }
      const t = Math.min((progress - this.contactProgress) / (1 - this.contactProgress), 1);
      return Math.max(0.004, this.idleGap * t);
    }

    if (this.isCharging) {
      const ratio = (this.power - this.minPower) / (this.maxPower - this.minPower);
      return this.idleGap + ratio * this.maxPullback;
    }

    return this.idleGap;
  }

  updateCuePosition() {
    if (!this.mesh || !this.targetBall) return;

    if (this.targetBall.isPocketed || this.targetBall.isFalling) {
      this.cancelStrokeAndHide();
      return;
    }

    const targetElevation = this.getElevation();

    // أثناء السحب والضرب نطبق زاوية الرفع مباشرة، حتى تبقى العصا فوق الحافة
    // طوال مسارها. أثناء التصويب فقط نستخدم انتقالاً ناعماً.
    if (this.isCharging || this.isStriking) {
      this.currentElevation = targetElevation;
    } else {
      this.currentElevation += (targetElevation - this.currentElevation) * 0.42;
    }

    const flatDirection = this.aimDirection.clone().normalize();
    this.cueAxis.set(
      flatDirection.x * Math.cos(this.currentElevation),
      -Math.sin(this.currentElevation),
      flatDirection.z * Math.cos(this.currentElevation)
    ).normalize();

    const gap = this.getGap();
    const contactHeight = this.shotMode === 'jump' ? this.targetBall.radius * 0.28 : 0;
    const horizontalSurfaceRadius = Math.sqrt(
      Math.max(0.000001, this.targetBall.radius ** 2 - contactHeight ** 2)
    );

    // نقطة التماس على سطح الكرة.
    const contactPoint = this.targetBall.position
      .clone()
      .add(new THREE.Vector3(0, contactHeight, 0))
      .add(flatDirection.clone().multiplyScalar(-horizontalSurfaceRadius));

    // السحب يتم على محور العصا المائل نفسه، وليس أفقياً على سطح الطاولة.
    // لذلك كلما رجعت العصا للخلف يرتفع الرأس والمؤخرة معاً فوق الحافة.
    this.tipEnd.copy(contactPoint).addScaledVector(this.cueAxis, -gap);

    const center = this.tipEnd.clone().addScaledVector(this.cueAxis, -this.cueLength / 2);
    this.mesh.position.copy(center);

    const quaternion = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      this.cueAxis
    );
    this.mesh.quaternion.copy(quaternion);
    this.mesh.visible = this.isVisible && this.enabled;
  }

  cancelStrokeAndHide() {
    this.isCharging = false;
    this.isStriking = false;
    this.hasStruck = false;
    this.strikeProgress = 0;
    this.power = 0;
    this.isVisible = false;
    if (this.mesh) this.mesh.visible = false;
  }

  strikeBall() {
    const shotSpeed = this.power * 6.0;
    const powerRatio = (this.power - this.minPower) / (this.maxPower - this.minPower);
    const jumpEnabled = this.shotMode === 'jump' && powerRatio >= JUMP.MIN_POWER_RATIO;
    const elevation = jumpEnabled ? THREE.MathUtils.degToRad(this.shotElevationDeg) : 0;

    const horizontalSpeed = shotSpeed * Math.cos(elevation);
    const verticalSpeed = jumpEnabled
      ? shotSpeed * Math.sin(elevation) * JUMP.VERTICAL_IMPULSE_SCALE
      : 0;

    this.targetBall.velocity.copy(this.aimDirection).multiplyScalar(horizontalSpeed);
    this.targetBall.velocity.y = verticalSpeed;
    this.targetBall.position.y = this.targetBall.radius + (jumpEnabled ? JUMP.GROUND_EPSILON : 0);
    this.targetBall.isAirborne = jumpEnabled;
    this.targetBall.isResting = false;
    this.targetBall.isSliding = !jumpEnabled;

    // عزم ثلاثي المحاور من نقطة تماس مرتفعة وضربة عصا مائلة.
    const sideOffset = 0.004;
    const contactOffset = this.aimDirection.clone().multiplyScalar(-this.targetBall.radius * 0.92);
    contactOffset.y = jumpEnabled ? this.targetBall.radius * 0.28 : 0;
    contactOffset.x += -this.aimDirection.z * sideOffset;
    contactOffset.z += this.aimDirection.x * sideOffset;

    const cueImpulseDirection = this.aimDirection
      .clone()
      .multiplyScalar(Math.cos(elevation));
    cueImpulseDirection.y = -Math.sin(elevation);
    cueImpulseDirection.normalize();

    const cueImpulse = cueImpulseDirection.multiplyScalar(this.targetBall.mass * shotSpeed);
    const torqueImpulse = new THREE.Vector3().crossVectors(contactOffset, cueImpulse);
    this.targetBall.angularVelocity.addScaledVector(
      torqueImpulse,
      0.58 / this.targetBall.inertia
    );

    if (this.onStrike) {
      this.onStrike({
        power: this.power,
        direction: this.aimDirection.clone(),
        mode: this.shotMode,
        elevationDeg: jumpEnabled ? this.shotElevationDeg : 0,
        verticalSpeed
      });
    }
  }

  update(dt = 1 / 60) {
    if (!this.enabled) {
      this.mesh.visible = false;
      return;
    }

    // عندما تبدأ الكرة البيضاء بالسقوط في الجيب تختفي العصا فوراً ولا تتبعها للأسفل.
    if (!this.targetBall || this.targetBall.isPocketed || this.targetBall.isFalling) {
      this.cancelStrokeAndHide();
      return;
    }

    if (this.isStriking) {
      this.strikeProgress += 1.2 * dt;
      this.updateCuePosition();

      if (this.strikeProgress >= this.contactProgress && !this.hasStruck) {
        this.hasStruck = true;
        this.strikeBall();
        this.mesh.visible = false;
        this.isVisible = false;
      }

      if (this.strikeProgress >= 1) {
        this.isStriking = false;
        this.hasStruck = false;
        this.isVisible = false;
        this.mesh.visible = false;
        this.power = 0;
      }
    } else if (this.isCharging) {
      this.power = Math.min(this.maxPower, this.power + 0.30 * dt);
      this.updateCuePosition();
    }

    const cueBall = this.targetBall;
    if (cueBall && !cueBall.isPocketed && !this.isStriking && !this.isCharging) {
      const isStopped = (
        !cueBall.isAirborne &&
        (cueBall.velocity.lengthSq() < 0.001 || cueBall.isResting)
      );

      if (isStopped) {
        this.isVisible = true;
        this.updateCuePosition();
      } else {
        this.isVisible = false;
        this.mesh.visible = false;
      }
    }
  }

  setTargetBall(ball) {
    this.targetBall = ball;

    if (!ball || ball.isPocketed || ball.isFalling) {
      this.cancelStrokeAndHide();
      return;
    }

    this.isVisible = true;
    this.currentElevation = this.getElevation();
    this.updateCuePosition();
  }

  setShotMode(mode) {
    this.shotMode = mode === 'jump' ? 'jump' : 'normal';
    this.updateCuePosition();
  }

  setShotElevation(degrees) {
    this.shotElevationDeg = THREE.MathUtils.clamp(
      Number(degrees) || JUMP.DEFAULT_ANGLE_DEG,
      JUMP.MIN_ANGLE_DEG,
      JUMP.MAX_ANGLE_DEG
    );
    this.updateCuePosition();
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.isCharging = false;
      this.isStriking = false;
      this.isVisible = false;
      this.mesh.visible = false;
    }
  }
}
