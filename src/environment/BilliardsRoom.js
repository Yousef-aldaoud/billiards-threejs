import * as THREE from 'three';

function makeWoodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3a2518';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const plankHeight = 96;
  for (let row = 0; row < Math.ceil(canvas.height / plankHeight); row++) {
    const y = row * plankHeight;
    const offset = row % 2 ? 120 : 0;

    for (let x = -offset; x < canvas.width; x += 320) {
      const lightness = 35 + ((row * 17 + x) % 18);
      ctx.fillStyle = `hsl(27 38% ${lightness}%)`;
      ctx.fillRect(x + 2, y + 2, 316, plankHeight - 4);

      for (let line = 0; line < 5; line++) {
        ctx.strokeStyle = `rgba(25, 10, 3, ${0.10 + line * 0.015})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const waveY = y + 15 + line * 15;
        ctx.moveTo(x + 8, waveY);
        ctx.bezierCurveTo(x + 90, waveY - 9, x + 210, waveY + 10, x + 308, waveY - 2);
        ctx.stroke();
      }
    }

    ctx.fillStyle = 'rgba(8, 4, 2, .35)';
    ctx.fillRect(0, y, canvas.width, 3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.3, 1.9);
  texture.anisotropy = 8;
  return texture;
}

function makePosterTexture(title, subtitle, accent) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 768, 1024);
  gradient.addColorStop(0, '#0c1717');
  gradient.addColorStop(1, '#162c28');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 768, 1024);

  ctx.fillStyle = accent;
  ctx.fillRect(58, 70, 652, 18);
  ctx.fillRect(58, 930, 652, 8);

  const balls = [
    [235, 390, '#f2c94c', '1'],
    [385, 325, '#1f68db', '2'],
    [525, 410, '#d83c3c', '3'],
    [380, 505, '#111111', '8']
  ];

  for (const [x, y, color, number] of balls) {
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.arc(x, y, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = '#ffffff';
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 42px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(number, x, y + 2);
  }

  ctx.fillStyle = '#f5ead2';
  ctx.font = 'bold 62px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(title, 384, 700);
  ctx.fillStyle = '#a9c6bd';
  ctx.font = '30px Arial';
  ctx.fillText(subtitle, 384, 760);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function addFramedPoster(group, position, rotationY, texture, size = [1.05, 1.4]) {
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(size[0] + 0.10, size[1] + 0.10, 0.055),
    new THREE.MeshStandardMaterial({ color: 0x1d120b, roughness: 0.48 })
  );
  frame.position.copy(position);
  frame.rotation.y = rotationY;
  frame.castShadow = true;
  group.add(frame);

  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(size[0], size[1]),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.72 })
  );
  art.position.copy(position);
  const normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
  art.position.addScaledVector(normal, 0.031);
  art.rotation.y = rotationY;
  group.add(art);
}

function addWallSconce(group, position, rotationY) {
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.10, 0.10),
    new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.38, metalness: 0.55 })
  );
  base.position.copy(position);
  base.rotation.y = rotationY;
  group.add(base);

  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.18, 0.23, 20, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xffd9a4,
      emissive: 0xffb85c,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide
    })
  );
  shade.position.copy(position).add(new THREE.Vector3(0, -0.16, 0));
  shade.rotation.x = Math.PI;
  shade.rotation.y = rotationY;
  group.add(shade);

  const light = new THREE.PointLight(0xffc980, 0.48, 4.2, 2);
  light.position.copy(position).add(new THREE.Vector3(0, -0.30, 0));
  group.add(light);
}

function addCueRack(group, wallX) {
  const sign = Math.sign(wallX);
  const rack = new THREE.Group();
  rack.position.set(wallX - sign * 0.13, 0.82, -1.1);
  rack.rotation.z = 0;

  const wood = new THREE.MeshStandardMaterial({ color: 0x6b371d, roughness: 0.52 });
  const support1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 1.25), wood);
  const support2 = support1.clone();
  support1.position.y = -0.48;
  support2.position.y = 0.48;
  rack.add(support1, support2);

  for (let i = 0; i < 6; i++) {
    const cue = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.018, 1.55, 12),
      new THREE.MeshStandardMaterial({ color: i % 2 ? 0xd0a169 : 0xb98045, roughness: 0.45 })
    );
    cue.rotation.x = Math.PI / 2;
    cue.position.set(0, 0, -0.50 + i * 0.20);
    rack.add(cue);
  }

  rack.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
  group.add(rack);
}

export function createBilliardsRoom(scene) {
  const room = new THREE.Group();
  room.name = 'BilliardsRoom';
  scene.add(room);

  const floorY = -0.82;
  const roomWidth = 9.4;
  const roomLength = 7.6;
  const wallHeight = 3.9;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(roomWidth, roomLength),
    new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.78, metalness: 0.02 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  room.add(floor);

  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(4.1, 3.25),
    new THREE.MeshStandardMaterial({ color: 0x172b28, roughness: 1 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = floorY + 0.008;
  rug.receiveShadow = true;
  room.add(rug);

  const rugBorder = new THREE.Mesh(
    new THREE.RingGeometry(1.55, 1.62, 4),
    new THREE.MeshStandardMaterial({ color: 0xb28a4d, roughness: 0.85, side: THREE.DoubleSide })
  );
  rugBorder.rotation.x = -Math.PI / 2;
  rugBorder.rotation.z = Math.PI / 4;
  rugBorder.scale.set(1.24, 1, 0.98);
  rugBorder.position.y = floorY + 0.012;
  room.add(rugBorder);

  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x26312f, roughness: 0.92 });
  const panelMaterial = new THREE.MeshStandardMaterial({ color: 0x17201f, roughness: 0.82 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0x6b3b22, roughness: 0.58 });

  const wallY = floorY + wallHeight / 2;
  const walls = [
    [roomWidth, wallHeight, 0.16, 0, wallY, -roomLength / 2],
    [roomWidth, wallHeight, 0.16, 0, wallY, roomLength / 2],
    [0.16, wallHeight, roomLength, -roomWidth / 2, wallY, 0],
    [0.16, wallHeight, roomLength, roomWidth / 2, wallY, 0]
  ];

  for (const [w, h, d, x, y, z] of walls) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMaterial);
    wall.position.set(x, y, z);
    wall.receiveShadow = true;
    room.add(wall);
  }

  // ألواح سفلية وقواعد خشبية تجعل الغرفة أغنى بصرياً.
  for (const z of [-roomLength / 2 + 0.09, roomLength / 2 - 0.09]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(roomWidth - 0.18, 1.05, 0.07), panelMaterial);
    panel.position.set(0, floorY + 0.53, z);
    room.add(panel);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(roomWidth - 0.12, 0.08, 0.10), trimMaterial);
    trim.position.set(0, floorY + 1.08, z);
    room.add(trim);
  }

  for (const x of [-roomWidth / 2 + 0.09, roomWidth / 2 - 0.09]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.05, roomLength - 0.18), panelMaterial);
    panel.position.set(x, floorY + 0.53, 0);
    room.add(panel);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, roomLength - 0.12), trimMaterial);
    trim.position.set(x, floorY + 1.08, 0);
    room.add(trim);
  }

  // حواف أرضية متصلة.
  for (const z of [-roomLength / 2 + 0.10, roomLength / 2 - 0.10]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(roomWidth - 0.15, 0.14, 0.12), trimMaterial);
    base.position.set(0, floorY + 0.07, z);
    room.add(base);
  }
  for (const x of [-roomWidth / 2 + 0.10, roomWidth / 2 - 0.10]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, roomLength - 0.15), trimMaterial);
    base.position.set(x, floorY + 0.07, 0);
    room.add(base);
  }

  addFramedPoster(
    room,
    new THREE.Vector3(-1.45, 1.23, -roomLength / 2 + 0.09),
    0,
    makePosterTexture('BILLIARDS', 'CLUB NIGHT', '#e0aa45')
  );
  addFramedPoster(
    room,
    new THREE.Vector3(1.45, 1.23, -roomLength / 2 + 0.09),
    0,
    makePosterTexture('EIGHT BALL', 'PLAY WITH CONTROL', '#58a6d8')
  );

  addCueRack(room, roomWidth / 2);

  // مقعد جانبي بسيط.
  const benchMaterial = new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.62 });
  const cushionMaterial = new THREE.MeshStandardMaterial({ color: 0x233d37, roughness: 0.88 });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.28, 0.52), cushionMaterial);
  bench.position.set(-1.25, floorY + 0.48, roomLength / 2 - 0.46);
  bench.castShadow = true;
  room.add(bench);
  for (const x of [-2.05, -0.45]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.38), benchMaterial);
    leg.position.set(x, floorY + 0.24, roomLength / 2 - 0.46);
    room.add(leg);
  }

  addWallSconce(room, new THREE.Vector3(-3.25, 1.75, -roomLength / 2 + 0.12), 0);
  addWallSconce(room, new THREE.Vector3(3.25, 1.75, -roomLength / 2 + 0.12), 0);
  addWallSconce(room, new THREE.Vector3(-roomWidth / 2 + 0.12, 1.65, 2.15), Math.PI / 2);
  addWallSconce(room, new THREE.Vector3(roomWidth / 2 - 0.12, 1.65, -2.15), -Math.PI / 2);

  return room;
}
