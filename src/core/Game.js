import { Ball } from './Ball.js';
import { Table } from './Table.js';
import { Cue } from './Cue.js';
import { PhysicsEngine } from './PhysicsEngine.js';
import {
  BALL,
  BALL_DATA,
  SIZE_MULTIPLIERS,
  TEAMS,
  TABLE
} from '../utils/Constants.js';

export class Game {
  constructor(scene, camera, callbacks = {}) {
    this.scene = scene;
    this.camera = camera;
    this.callbacks = callbacks;

    this.table = null;
    this.balls = [];
    this.physics = null;
    this.cue = null;

    this.settings = {
      sizeMode: 'equal'
    };

    this.currentTurn = 'solids';
    this.turnNumber = 1;
    this.totalShots = 0;
    this.teamShots = { solids: 0, stripes: 0 };
    this.points = { solids: 0, stripes: 0 };
    this.pocketed = { solids: 0, stripes: 0 };
    this.fouls = { solids: 0, stripes: 0 };
    this.remaining = { solids: 7, stripes: 7 };
    this.matchStartTime = Date.now();
    this.gameOver = false;
    this.winner = null;
    this.loser = null;
    this.resultReason = '';
    this.cueRespawnScheduled = false;

    this.shot = {
      active: false,
      pocketedTeams: new Set(),
      cueBallPocketed: false,
      blackPocketed: false
    };

    this.init();
  }

  init() {
    this.table = new Table(this.scene);
    this.createBalls();
    this.physics = new PhysicsEngine(this.balls, this.table, (event) => this.emitSound(event));
    this.cue = new Cue(this.scene, this.camera, (shotInfo) => this.beginShot(shotInfo));
    this.cue.setTargetBall(this.balls[0]);
    this.emitState('ابدأ المباراة بضربة الفريق الذهبي.');
  }

  getRadius(number, kind) {
    if (kind === 'cue' || this.settings.sizeMode === 'equal') return BALL.RADIUS;
    return BALL.RADIUS * SIZE_MULTIPLIERS[number - 1];
  }

  createBalls() {
    const cueBall = new Ball({
      id: 0,
      number: 0,
      x: -0.72,
      z: 0,
      y: BALL.RADIUS,
      color: '#ffffff',
      team: 'cue',
      kind: 'cue',
      radius: this.getRadius(0, 'cue'),
      mass: BALL.MASS,
      texturePath: '/assets/balls/ball-0.png'
    });

    this.balls.push(cueBall);
    this.scene.add(cueBall.mesh);

    const maxRadius = Math.max(...BALL_DATA.map((data) => this.getRadius(data.number, data.kind)));
    const spacing = maxRadius * 2.13;
    const startX = 0.48;
    const startZ = 0;

    let index = 1;
    for (let row = 0; row < 5; row++) {
      for (let column = 0; column <= row; column++) {
        const data = BALL_DATA[index - 1];
        if (!data) break;

        const radius = this.getRadius(data.number, data.kind);
        const x = startX + row * spacing * 0.866;
        const z = startZ + (column - row / 2) * spacing;

        const ball = new Ball({
          id: index,
          number: data.number,
          x,
          z,
          y: radius,
          color: data.color,
          team: data.team,
          kind: data.kind,
          radius,
          mass: BALL.MASS,
          texturePath: `/assets/balls/ball-${data.number}.png`
        });

        this.balls.push(ball);
        this.scene.add(ball.mesh);
        index++;
      }
    }
  }

  beginShot(shotInfo = {}) {
    if (this.gameOver || this.shot.active) return;

    this.shot.active = true;
    this.shot.pocketedTeams = new Set();
    this.shot.cueBallPocketed = false;
    this.shot.blackPocketed = false;

    this.totalShots += 1;
    this.teamShots[this.currentTurn] += 1;

    const cueBall = this.balls[0];
    const powerRatio = Math.max(0.08, Math.min(1, (shotInfo.power || 0.1) / 0.8));
    this.emitSound({
      type: 'cue',
      intensity: 0.45 + powerRatio * 0.55,
      volume: 0.38 + powerRatio * 0.48,
      rate: shotInfo.mode === 'jump' ? 0.94 : 1.0,
      pan: Math.max(-1, Math.min(1, cueBall.position.x / (TABLE.WIDTH / 2)))
    });

    const shotDescription = shotInfo.mode === 'jump'
      ? `ضربة قفز بزاوية ${Math.round(shotInfo.elevationDeg || 0)}°`
      : 'ضربة عادية';

    this.emitState(`الضربة رقم ${this.totalShots} بواسطة ${this.teamLabel(this.currentTurn)} — ${shotDescription}.`);
  }

  update(dt = 1 / 60) {
    if (this.gameOver) {
      this.cue.update(dt);
      return;
    }

    this.physics.update(dt);
    this.cue.update(dt);
    this.processNewPocketedBalls();
    this.finishShotWhenResting();
  }

  processNewPocketedBalls() {
    for (const ball of this.balls) {
      // نسجل الكرة من لحظة بدء سقوطها، وليس بعد اختفائها فقط.
      // هذا يمنع ضياع حدث الكرة السوداء إذا انتهت بقية الحركة أثناء أنيميشن السقوط.
      if ((!ball.isFalling && !ball.isPocketed) || ball.isCounted) continue;
      ball.isCounted = true;

      if (ball.isCueBall) {
        this.shot.cueBallPocketed = true;
        this.fouls[this.currentTurn] += 1;
        this.points[this.currentTurn] = Math.max(0, this.points[this.currentTurn] - 25);
        this.emitState('خطأ: الكرة البيضاء دخلت الجيب. سيتم تبديل الدور.');
        this.scheduleCueBallRespawn();
        continue;
      }

      if (ball.kind === 'black') {
        this.shot.blackPocketed = true;
        continue;
      }

      if (ball.team === 'solids' || ball.team === 'stripes') {
        this.pocketed[ball.team] += 1;
        this.remaining[ball.team] = Math.max(0, this.remaining[ball.team] - 1);
        this.points[ball.team] += 100;
        this.shot.pocketedTeams.add(ball.team);
        this.emitState(`الكرة ${ball.number} دخلت الجيب: +100 نقطة لـ${this.teamLabel(ball.team)}.`);
      }
    }
  }

  scheduleCueBallRespawn() {
    if (this.cueRespawnScheduled) return;
    this.cueRespawnScheduled = true;

    const tryRespawn = () => {
      const cueBall = this.balls[0];

      // لا نعيد الكرة البيضاء وهي ما زالت داخل حركة السقوط.
      if (cueBall?.isFalling) {
        window.setTimeout(tryRespawn, 120);
        return;
      }

      if (!this.gameOver && cueBall) {
        cueBall.resetPosition(-0.72, 0, cueBall.radius);
        this.cue.setTargetBall(cueBall);
      }
      this.cueRespawnScheduled = false;
    };

    window.setTimeout(tryRespawn, 250);
  }

  finishShotWhenResting() {
    if (!this.shot.active || !this.physics.isSystemAtRest()) return;

    this.shot.active = false;

    if (this.shot.blackPocketed) {
      this.resolveBlackBallResult();
      return;
    }

    if (this.shot.cueBallPocketed) {
      this.switchTurn();
      this.emitState(`تبدّل الدور بسبب الخطأ. الدور الآن لـ${this.teamLabel(this.currentTurn)}.`);
      return;
    }

    if (this.shot.pocketedTeams.has(this.currentTurn)) {
      this.points[this.currentTurn] += 25;
      this.emitState(`استمرار الدور لـ${this.teamLabel(this.currentTurn)} مع مكافأة +25 نقطة.`);
      return;
    }

    this.switchTurn();
    this.emitState(`انتهى الدور. الآن دور ${this.teamLabel(this.currentTurn)}.`);
  }

  resolveBlackBallResult() {
    const legalBlack = this.remaining[this.currentTurn] === 0 && !this.shot.cueBallPocketed;

    if (legalBlack) {
      this.winner = this.currentTurn;
      this.loser = this.otherTeam(this.currentTurn);
      this.points[this.winner] += 500;
      this.resultReason = 'تم إدخال الكرة السوداء بشكل قانوني بعد إنهاء جميع كرات الفريق.';
    } else {
      this.winner = this.otherTeam(this.currentTurn);
      this.loser = this.currentTurn;
      this.points[this.winner] += 500;
      this.resultReason = this.shot.cueBallPocketed
        ? 'دخلت الكرة البيضاء مع السوداء، لذلك خسر الفريق صاحب الضربة.'
        : 'تم إدخال الكرة السوداء قبل إنهاء جميع كرات الفريق.';
    }

    this.gameOver = true;
    this.cue.setEnabled(false);
    this.emitState(`انتهت المباراة: ${this.teamLabel(this.winner)} هو الفائز.`);

    if (this.callbacks.onGameOver) {
      this.callbacks.onGameOver(this.getState());
    }
  }

  switchTurn() {
    this.currentTurn = this.otherTeam(this.currentTurn);
    this.turnNumber += 1;
  }

  otherTeam(team) {
    return team === 'solids' ? 'stripes' : 'solids';
  }

  teamLabel(team) {
    return TEAMS[team]?.label || team;
  }


  setShotMode(mode) {
    if (!this.cue || this.shot.active || this.gameOver) return;
    this.cue.setShotMode(mode);
    const label = this.cue.shotMode === 'jump' ? 'ضربة قفز' : 'ضربة عادية';
    this.emitState(`تم اختيار ${label}.`);
  }

  setShotElevation(degrees) {
    if (!this.cue || this.shot.active || this.gameOver) return;
    this.cue.setShotElevation(degrees);
    if (this.cue.shotMode === 'jump') {
      this.emitState(`زاوية القفز: ${Math.round(this.cue.shotElevationDeg)}°.`);
    }
  }

  setSettings(nextSettings) {
    this.settings = {
      sizeMode: nextSettings.sizeMode || this.settings.sizeMode
    };
    this.resetMatch('تم تطبيق إعداد حجم الكرات وبدء مباراة جديدة.');
  }

  resetMatch(message = 'تمت إعادة المباراة.') {
    for (const ball of this.balls) {
      this.scene.remove(ball.mesh);
      ball.dispose();
    }

    this.balls = [];
    this.currentTurn = 'solids';
    this.turnNumber = 1;
    this.totalShots = 0;
    this.teamShots = { solids: 0, stripes: 0 };
    this.points = { solids: 0, stripes: 0 };
    this.pocketed = { solids: 0, stripes: 0 };
    this.fouls = { solids: 0, stripes: 0 };
    this.remaining = { solids: 7, stripes: 7 };
    this.matchStartTime = Date.now();
    this.gameOver = false;
    this.winner = null;
    this.loser = null;
    this.resultReason = '';
    this.cueRespawnScheduled = false;
    this.shot = {
      active: false,
      pocketedTeams: new Set(),
      cueBallPocketed: false,
      blackPocketed: false
    };

    this.createBalls();
    this.physics.balls = this.balls;
    this.cue.setEnabled(true);
    this.cue.setTargetBall(this.balls[0]);
    this.emitState(message);
  }

  getState() {
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - this.matchStartTime) / 1000));

    return {
      settings: { ...this.settings },
      currentTurn: this.currentTurn,
      currentTurnLabel: this.teamLabel(this.currentTurn),
      turnNumber: this.turnNumber,
      totalShots: this.totalShots,
      teamShots: { ...this.teamShots },
      points: { ...this.points },
      pocketed: { ...this.pocketed },
      remaining: { ...this.remaining },
      fouls: { ...this.fouls },
      elapsedSeconds,
      gameOver: this.gameOver,
      winner: this.winner,
      winnerLabel: this.winner ? this.teamLabel(this.winner) : null,
      loser: this.loser,
      loserLabel: this.loser ? this.teamLabel(this.loser) : null,
      resultReason: this.resultReason,
      shotMode: this.cue?.shotMode || 'normal',
      shotElevationDeg: this.cue?.shotElevationDeg || 0
    };
  }


  emitSound(event) {
    if (this.callbacks.onSound) {
      this.callbacks.onSound(event);
    }
  }

  emitState(message) {
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(this.getState(), message);
    }
  }
}
