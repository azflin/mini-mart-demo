import { Vector3, Euler, MathUtils } from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { overlapsAny, findLandingY } from './collision.js';

const EYE_HEIGHT = 2.0;
const MOVE_SPEED = 6.0;
const JUMP_VELOCITY = 7.0;
const GRAVITY = -16.0;
const LOOK_SPEED = 0.004; // mobile touch look sensitivity

const _forward = new Vector3();
const _right = new Vector3();
const _euler = new Euler(0, 0, 0, 'YXZ');

export const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

export class Player {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.velocity = new Vector3();
    this.onGround = true;
    this.collisionBoxes = [];
    this.active = false; // replaces pointer lock check on mobile

    // Mobile touch state
    this.joystickInput = { x: 0, y: 0 }; // -1..1
    this.lookTouchId = null;
    this.lookTouchStart = { x: 0, y: 0 };

    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: false,
    };

    if (isMobile) {
      this._setupMobileControls();
      this.controls = { isLocked: false, lock() {}, unlock() {}, addEventListener() {} };
    } else {
      this.controls = new PointerLockControls(camera, domElement);
      this._onKeyDown = this._onKeyDown.bind(this);
      this._onKeyUp = this._onKeyUp.bind(this);
      document.addEventListener('keydown', this._onKeyDown);
      document.addEventListener('keyup', this._onKeyUp);
    }

    camera.position.set(0, EYE_HEIGHT, 19.5);
  }

  _onKeyDown(e) {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp':    this.keys.forward = true; break;
      case 'KeyS': case 'ArrowDown':  this.keys.backward = true; break;
      case 'KeyA': case 'ArrowLeft':  this.keys.left = true; break;
      case 'KeyD': case 'ArrowRight': this.keys.right = true; break;
      case 'Space': this.keys.jump = true; break;
    }
  }

  _onKeyUp(e) {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp':    this.keys.forward = false; break;
      case 'KeyS': case 'ArrowDown':  this.keys.backward = false; break;
      case 'KeyA': case 'ArrowLeft':  this.keys.left = false; break;
      case 'KeyD': case 'ArrowRight': this.keys.right = false; break;
      case 'Space': this.keys.jump = false; break;
    }
  }

  _setupMobileControls() {
    // ── Joystick ──
    const joystickArea = document.getElementById('joystick-area');
    const joystickKnob = document.getElementById('joystick-knob');
    let joystickTouchId = null;
    let joystickCenter = { x: 0, y: 0 };
    const joystickRadius = 40;

    joystickArea.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      joystickTouchId = t.identifier;
      const rect = joystickArea.getBoundingClientRect();
      joystickCenter.x = rect.left + rect.width / 2;
      joystickCenter.y = rect.top + rect.height / 2;
    }, { passive: false });

    joystickArea.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier !== joystickTouchId) continue;
        let dx = t.clientX - joystickCenter.x;
        let dy = t.clientY - joystickCenter.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > joystickRadius) {
          dx = dx / dist * joystickRadius;
          dy = dy / dist * joystickRadius;
        }
        this.joystickInput.x = dx / joystickRadius;
        this.joystickInput.y = dy / joystickRadius;
        joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      }
    }, { passive: false });

    const resetJoystick = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== joystickTouchId) continue;
        joystickTouchId = null;
        this.joystickInput.x = 0;
        this.joystickInput.y = 0;
        joystickKnob.style.transform = 'translate(0, 0)';
      }
    };
    joystickArea.addEventListener('touchend', resetJoystick);
    joystickArea.addEventListener('touchcancel', resetJoystick);

    // ── Look (right side of screen) ──
    const lookArea = document.getElementById('look-area');

    lookArea.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.lookTouchId = t.identifier;
      this.lookTouchStart.x = t.clientX;
      this.lookTouchStart.y = t.clientY;
    }, { passive: false });

    lookArea.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier !== this.lookTouchId) continue;
        const dx = t.clientX - this.lookTouchStart.x;
        const dy = t.clientY - this.lookTouchStart.y;
        this.lookTouchStart.x = t.clientX;
        this.lookTouchStart.y = t.clientY;

        _euler.setFromQuaternion(this.camera.quaternion);
        _euler.y -= dx * LOOK_SPEED;
        _euler.x -= dy * LOOK_SPEED;
        _euler.x = MathUtils.clamp(_euler.x, -Math.PI / 2, Math.PI / 2);
        this.camera.quaternion.setFromEuler(_euler);
      }
    }, { passive: false });

    const resetLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouchId) {
          this.lookTouchId = null;
        }
      }
    };
    lookArea.addEventListener('touchend', resetLook);
    lookArea.addEventListener('touchcancel', resetLook);
  }

  activate() {
    this.active = true;
  }

  update(delta) {
    const isActive = isMobile ? this.active : this.controls.isLocked;
    if (!isActive) return;

    const pos = this.camera.position;
    const boxes = this.collisionBoxes;

    // Horizontal movement direction
    this.camera.getWorldDirection(_forward);
    _forward.y = 0;
    _forward.normalize();
    _right.crossVectors(_forward, this.camera.up).normalize();

    let moveX = 0;
    let moveZ = 0;

    if (isMobile) {
      // Joystick: y is forward/back (inverted), x is strafe
      moveX += _forward.x * -this.joystickInput.y + _right.x * this.joystickInput.x;
      moveZ += _forward.z * -this.joystickInput.y + _right.z * this.joystickInput.x;
    } else {
      if (this.keys.forward)  { moveX += _forward.x; moveZ += _forward.z; }
      if (this.keys.backward) { moveX -= _forward.x; moveZ -= _forward.z; }
      if (this.keys.left)     { moveX -= _right.x;   moveZ -= _right.z; }
      if (this.keys.right)    { moveX += _right.x;   moveZ += _right.z; }
    }

    const len = Math.sqrt(moveX * moveX + moveZ * moveZ);
    if (len > 0) {
      const speed = MOVE_SPEED * delta / (len > 1 ? len : 1);
      moveX *= speed;
      moveZ *= speed;
    }

    // Jump / gravity
    if (this.onGround && this.keys.jump) {
      this.velocity.y = JUMP_VELOCITY;
      this.onGround = false;
    }
    this.velocity.y += GRAVITY * delta;
    const moveY = this.velocity.y * delta;

    // Resolve X
    const newX = pos.x + moveX;
    if (!overlapsAny(newX, pos.y, pos.z, boxes)) {
      pos.x = newX;
    }

    // Resolve Z
    const newZ = pos.z + moveZ;
    if (!overlapsAny(pos.x, pos.y, newZ, boxes)) {
      pos.z = newZ;
    }

    // Resolve Y
    const newY = pos.y + moveY;
    if (newY <= EYE_HEIGHT) {
      pos.y = EYE_HEIGHT;
      this.velocity.y = 0;
      this.onGround = true;
    } else if (!overlapsAny(pos.x, newY, pos.z, boxes)) {
      pos.y = newY;
    } else if (this.velocity.y < 0) {
      const landY = findLandingY(pos.x, newY, pos.z, boxes);
      if (landY > 0) {
        pos.y = landY;
        this.velocity.y = 0;
        this.onGround = true;
      } else {
        this.velocity.y = 0;
      }
    } else {
      this.velocity.y = 0;
    }
  }
}
