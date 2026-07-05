import * as THREE from 'three';
import { BALL, TIME, REST_THRESHOLD, JUMP } from '../utils/Constants.js';

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

function getBallTexture(texturePath) {
  if (!textureCache.has(texturePath)) {
    const texture = textureLoader.load(texturePath);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    texture.wrapS = THREE.RepeatWrapping;
    textureCache.set(texturePath, texture);
  }
  return textureCache.get(texturePath);
}

export class Ball {
  constructor({
    id,
    x,
    z,
    y,
    color,
    number = 0,
    team = 'cue',
    kind = 'cue',
    radius = BALL.RADIUS,
    mass = BALL.MASS,
    texturePath = '/assets/balls/ball-0.png'
  }) {
    this.id = id;
    this.number = number;
    this.team = team;
    this.kind = kind;
    this.color = color;

    this.position = new THREE.Vector3(x, y, z);
    this.velocity = new THREE.Vector3();
    this.acceleration = new THREE.Vector3();
    this.angularVelocity = new THREE.Vector3();
    this.angularAcceleration = new THREE.Vector3();

    this.mass = mass;
    this.radius = radius;
    this.inertia = BALL.inertia(this.radius, this.mass);

    this.isSliding = false;
    this.isResting = false;
    this.isAirborne = false;
    this.isPocketed = false;
    this.isFalling = false;
    this.isCueBall = kind === 'cue';
    this.isCounted = false;

    this.fallProgress = 0;
    this.fallStartPosition = new THREE.Vector3();
    this.fallTargetPosition = new THREE.Vector3();
    this.fallSpeed = 0.62;

    const geometry = new THREE.SphereGeometry(this.radius, 32, 24);
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: getBallTexture(texturePath),
      roughness: 0.16,
      metalness: 0.02,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData.ball = this;

    this.updateMesh();
  }

  updateMesh(dt = TIME.DELTA) {
    this.mesh.position.copy(this.position);

    const omega = this.angularVelocity.length();
    if (omega > 0.0001) {
      const axis = this.angularVelocity.clone().normalize();
      const angle = omega * dt;
      const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
      this.mesh.quaternion.premultiply(q);
    }
  }

  getSlipVelocity() {
    const contactRadius = new THREE.Vector3(0, -this.radius, 0);
    const omegaCrossR = new THREE.Vector3().crossVectors(this.angularVelocity, contactRadius);
    const slip = this.velocity.clone().add(omegaCrossR);
    slip.y = 0;
    return slip;
  }

  getKineticEnergy() {
    const linear = 0.5 * this.mass * this.velocity.lengthSq();
    const rotational = 0.5 * this.inertia * this.angularVelocity.lengthSq();
    return linear + rotational;
  }

  integrate(dt = TIME.DELTA) {
    if (this.isResting || this.isPocketed) return;

    if (this.isFalling) {
      this.updateFall(dt);
      return;
    }

    // Euler-Cromer: السرعة أولاً ثم الموضع.
    this.velocity.addScaledVector(this.acceleration, dt);
    this.position.addScaledVector(this.velocity, dt);
    this.angularVelocity.addScaledVector(this.angularAcceleration, dt);

    this.updateMesh(dt);
  }

  updateFall(dt) {
    this.fallProgress += dt * this.fallSpeed;

    if (this.fallProgress >= 1) {
      this.fallProgress = 1;
      this.isFalling = false;
      this.isPocketed = true;
      this.mesh.visible = false;
    }

    const easedProgress = this.fallProgress * this.fallProgress;
    this.position.lerpVectors(this.fallStartPosition, this.fallTargetPosition, easedProgress);
    this.mesh.rotation.x += dt * 2.5;
    this.mesh.rotation.z += dt * 1.8;
    this.mesh.position.copy(this.position);

    const scale = 1 - this.fallProgress * 0.72;
    this.mesh.scale.setScalar(scale);
  }

  checkRestState() {
    if (this.isPocketed || this.isFalling || this.isAirborne) return;
    if (this.position.y > this.radius + JUMP.GROUND_EPSILON) return;

    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const verticalSpeed = Math.abs(this.velocity.y);
    const omega = this.angularVelocity.length();
    const energy = this.getKineticEnergy();

    if (
      horizontalSpeed < REST_THRESHOLD.VELOCITY &&
      verticalSpeed < REST_THRESHOLD.VERTICAL &&
      omega < REST_THRESHOLD.ANGULAR &&
      energy < REST_THRESHOLD.ENERGY
    ) {
      this.velocity.set(0, 0, 0);
      this.acceleration.set(0, 0, 0);
      this.angularVelocity.set(0, 0, 0);
      this.angularAcceleration.set(0, 0, 0);
      this.position.y = this.radius;
      this.isResting = true;
      this.isSliding = false;
      this.isAirborne = false;
    }
  }

  pocket(pocketPosition = null) {
    if (this.isPocketed || this.isFalling) return;

    this.fallStartPosition.copy(this.position);
    if (pocketPosition) {
      this.fallTargetPosition.set(pocketPosition.x, -0.3, pocketPosition.z);
    } else {
      this.fallTargetPosition.set(this.position.x, -0.3, this.position.z);
    }

    this.isFalling = true;
    this.isAirborne = false;
    this.fallProgress = 0;
    this.velocity.set(0, 0, 0);
    this.acceleration.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.angularAcceleration.set(0, 0, 0);
    this.isResting = false;
  }

  resetPosition(x, z, y) {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.acceleration.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.angularAcceleration.set(0, 0, 0);
    this.isResting = true;
    this.isAirborne = false;
    this.isPocketed = false;
    this.isFalling = false;
    this.isSliding = false;
    this.isCounted = false;
    this.fallProgress = 0;
    this.mesh.scale.set(1, 1, 1);
    this.mesh.rotation.set(0, 0, 0);
    this.mesh.visible = true;
    this.updateMesh();
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
