import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Game } from './core/Game.js';
import { SoundManager } from './audio/SoundManager.js';
import { createBilliardsRoom } from './environment/BilliardsRoom.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171d1b);
scene.fog = new THREE.Fog(0x171d1b, 7.0, 15.5);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 3.5, 0.1);
camera.lookAt(0, 0, 0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.target.set(0, 0, 0);
controls.minPolarAngle = 0.1;
controls.maxPolarAngle = Math.PI / 3;
controls.minDistance = 1.5;
controls.maxDistance = 7.2;
controls.enablePan = false;
controls.mouseButtons.LEFT = null;
controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());

scene.add(new THREE.AmbientLight(0xffffff, 0.54));

const keyLight = new THREE.DirectionalLight(0xffffff, 1.05);
keyLight.position.set(2.5, 5, 2.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.left = -3;
keyLight.shadow.camera.right = 3;
keyLight.shadow.camera.top = 3;
keyLight.shadow.camera.bottom = -3;
scene.add(keyLight);

const fillLight = new THREE.PointLight(0xb9dcff, 0.48, 7);
fillLight.position.set(-2.4, 2.8, -1.7);
scene.add(fillLight);

const warmLight = new THREE.PointLight(0xffd9a1, 0.34, 6);
warmLight.position.set(2.2, 2.2, 1.5);
scene.add(warmLight);

createBilliardsRoom(scene);

const sound = new SoundManager();

const ui = {
  teamACard: document.getElementById('team-a-card'),
  teamBCard: document.getElementById('team-b-card'),
  teamAPoints: document.getElementById('team-a-points'),
  teamBPoints: document.getElementById('team-b-points'),
  teamAPocketed: document.getElementById('team-a-pocketed'),
  teamBPocketed: document.getElementById('team-b-pocketed'),
  teamAShots: document.getElementById('team-a-shots'),
  teamBShots: document.getElementById('team-b-shots'),
  turnNumber: document.getElementById('turn-number'),
  currentTeam: document.getElementById('current-team'),
  modeSummary: document.getElementById('mode-summary'),
  message: document.getElementById('message'),
  powerBar: document.getElementById('power-bar'),
  powerValue: document.getElementById('power-value'),
  sizeControl: document.getElementById('size-control'),
  sizeHelp: document.getElementById('size-help'),
  shotControl: document.getElementById('shot-control'),
  shotHelp: document.getElementById('shot-help'),
  elevationControl: document.getElementById('elevation-control'),
  elevationValue: document.getElementById('elevation-value'),
  applySettings: document.getElementById('apply-settings'),
  resetGame: document.getElementById('reset-game'),
  gameOver: document.getElementById('game-over'),
  resultTitle: document.getElementById('result-title'),
  resultSubtitle: document.getElementById('result-subtitle'),
  resultTurns: document.getElementById('result-turns'),
  resultPocketed: document.getElementById('result-pocketed'),
  resultFouls: document.getElementById('result-fouls'),
  resultDuration: document.getElementById('result-duration'),
  resultTeamA: document.getElementById('result-team-a'),
  resultTeamB: document.getElementById('result-team-b'),
  resultTeamAPoints: document.getElementById('result-team-a-points'),
  resultTeamBPoints: document.getElementById('result-team-b-points'),
  playAgain: document.getElementById('play-again'),
  closeResult: document.getElementById('close-result'),
  soundToggle: document.getElementById('sound-toggle')
};

const pendingSettings = {
  sizeMode: 'equal'
};

function formatDuration(totalSeconds) {
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function updateSegmented(control, value) {
  control.querySelectorAll('button').forEach((button) => {
    button.classList.toggle('active', button.dataset.value === value);
  });
}

function bindSizeControl() {
  ui.sizeControl.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-value]');
    if (!button) return;

    pendingSettings.sizeMode = button.dataset.value;
    updateSegmented(ui.sizeControl, pendingSettings.sizeMode);
    ui.sizeHelp.textContent = pendingSettings.sizeMode === 'equal'
      ? 'كل الكرات بنفس القياس'
      : 'فروقات واضحة ومحسوبة بالحجم';
  });
}

bindSizeControl();

function renderState(state, message = null) {
  ui.teamAPoints.textContent = state.points.solids;
  ui.teamBPoints.textContent = state.points.stripes;
  ui.teamAPocketed.textContent = state.pocketed.solids;
  ui.teamBPocketed.textContent = state.pocketed.stripes;
  ui.teamAShots.textContent = state.teamShots.solids;
  ui.teamBShots.textContent = state.teamShots.stripes;
  ui.turnNumber.textContent = state.turnNumber;
  ui.currentTeam.textContent = state.currentTurnLabel;

  ui.teamACard.classList.toggle('active', state.currentTurn === 'solids');
  ui.teamBCard.classList.toggle('active', state.currentTurn === 'stripes');

  const sizeLabel = state.settings.sizeMode === 'equal'
    ? 'كرات متساوية الحجم'
    : 'كرات بأحجام مختلفة';
  const shotLabel = state.shotMode === 'jump'
    ? `قفز ${Math.round(state.shotElevationDeg)}°`
    : 'ضربة عادية';
  ui.modeSummary.textContent = `${sizeLabel} • ${shotLabel}`;

  updateSegmented(ui.shotControl, state.shotMode);
  ui.elevationControl.disabled = state.shotMode !== 'jump';
  ui.elevationValue.textContent = `${Math.round(state.shotElevationDeg)}°`;
  ui.shotHelp.textContent = state.shotMode === 'jump'
    ? 'فيزياء قفز وجاذبية حقيقية'
    : 'ضربة أرضية عادية';

  if (message) ui.message.textContent = message;
}

function createConfetti() {
  ui.gameOver.querySelectorAll('.confetti').forEach((item) => item.remove());
  const colors = ['#ffd166', '#63b3ff', '#4de2a1', '#ff6b6b', '#b896ff'];

  for (let i = 0; i < 34; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.top = `${-20 - Math.random() * 50}px`;
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = `${Math.random() * 2.4}s`;
    piece.style.animationDuration = `${2.5 + Math.random() * 2.2}s`;
    piece.style.transform = `rotate(${Math.random() * 180}deg)`;
    ui.gameOver.appendChild(piece);
  }
}

function showGameOver(state) {
  ui.resultTitle.textContent = `${state.winnerLabel} فاز!`;
  ui.resultSubtitle.textContent = `${state.resultReason} ${state.loserLabel} خسر المباراة.`;
  ui.resultTurns.textContent = state.turnNumber;
  ui.resultPocketed.textContent = state.pocketed.solids + state.pocketed.stripes;
  ui.resultFouls.textContent = state.fouls.solids + state.fouls.stripes;
  ui.resultDuration.textContent = formatDuration(state.elapsedSeconds);
  ui.resultTeamAPoints.textContent = state.points.solids;
  ui.resultTeamBPoints.textContent = state.points.stripes;
  ui.resultTeamA.classList.toggle('winner', state.winner === 'solids');
  ui.resultTeamB.classList.toggle('winner', state.winner === 'stripes');
  ui.gameOver.classList.add('show');
  createConfetti();
}

const game = new Game(scene, camera, {
  onStateChange: renderState,
  onSound: (event) => {
    sound.play(event.type, {
      intensity: event.intensity,
      volume: event.volume,
      rate: event.rate,
      pan: event.pan
    });
  },
  onGameOver: (state) => {
    sound.play('win', { volume: 0.82, rate: 1, pan: 0 });
    showGameOver(state);
  }
});


ui.soundToggle.addEventListener('click', () => {
  const enabled = sound.toggle();
  ui.soundToggle.classList.toggle('active', enabled);
  ui.soundToggle.textContent = enabled ? '🔊 الصوت شغّال' : '🔇 الصوت مطفأ';
  if (enabled) {
    window.setTimeout(() => sound.play('ui', { volume: 0.35, rate: 1 }), 120);
  }
});

ui.shotControl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-value]');
  if (!button) return;

  const mode = button.dataset.value;
  updateSegmented(ui.shotControl, mode);
  ui.elevationControl.disabled = mode !== 'jump';
  ui.shotHelp.textContent = mode === 'jump'
    ? 'فيزياء قفز وجاذبية حقيقية'
    : 'ضربة أرضية عادية';
  game.setShotMode(mode);
});

ui.elevationControl.addEventListener('input', () => {
  const angle = Number(ui.elevationControl.value);
  ui.elevationValue.textContent = `${angle}°`;
  game.setShotElevation(angle);
});

ui.applySettings.addEventListener('click', () => {
  sound.play('ui', { volume: 0.28 });
  game.setSettings(pendingSettings);
  ui.gameOver.classList.remove('show');
});

ui.resetGame.addEventListener('click', () => {
  sound.play('ui', { volume: 0.28 });
  game.resetMatch();
  ui.gameOver.classList.remove('show');
});

ui.playAgain.addEventListener('click', () => {
  sound.play('ui', { volume: 0.32 });
  game.resetMatch('بدأت مباراة جديدة بنفس الإعدادات.');
  ui.gameOver.classList.remove('show');
});

ui.closeResult.addEventListener('click', () => {
  ui.gameOver.classList.remove('show');
});

const simulationClock = new THREE.Clock();
const fixedStep = 1 / 60;
let accumulator = 0;

function animate() {
  requestAnimationFrame(animate);

  // الفيزياء تعمل بزمن ثابت مستقل عن FPS الرسم.
  // إذا ثقل الرسم أو الصوت لا تصبح الكرات بطيئة ولا تتغير القوانين.
  const frameDelta = Math.min(simulationClock.getDelta(), 0.10);
  accumulator += frameDelta;

  let simulationSteps = 0;
  while (accumulator >= fixedStep && simulationSteps < 5) {
    game.update(fixedStep);
    accumulator -= fixedStep;
    simulationSteps += 1;
  }

  // نتخلص من تراكم كبير بعد إخفاء التبويب أو تعليق المتصفح.
  if (simulationSteps === 5) accumulator = 0;

  controls.update();

  const cue = game.cue;
  const powerPercent = cue && cue.isCharging
    ? ((cue.power - cue.minPower) / (cue.maxPower - cue.minPower)) * 100
    : 0;

  ui.powerBar.style.width = `${Math.max(0, Math.min(100, powerPercent))}%`;
  ui.powerValue.textContent = `${Math.round(powerPercent)}%`;

  renderer.render(scene, camera);
}

animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
