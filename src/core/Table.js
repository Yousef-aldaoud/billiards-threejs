import * as THREE from 'three';
import { TABLE } from '../utils/Constants.js';

export class Table {
  constructor(scene) {
    this.scene = scene;
    this.pockets = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.createTable();
  }

  createTable() {
    const width = TABLE.WIDTH;
    const length = TABLE.LENGTH;
    const border = TABLE.BORDER;
    const railHeight = TABLE.RAIL_HEIGHT;

    // قاعدة سفلية متصلة، حتى يظل جسم الطاولة قطعة واحدة من كل الجهات.
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(width + border * 3.15, 0.22, length + border * 3.15),
      new THREE.MeshStandardMaterial({ color: 0x211109, roughness: 0.76, metalness: 0.02 })
    );
    apron.position.y = -0.19;
    apron.castShadow = true;
    apron.receiveShadow = true;
    this.group.add(apron);

    const woodBase = new THREE.Mesh(
      new THREE.BoxGeometry(width + border * 2, 0.14, length + border * 2),
      new THREE.MeshPhysicalMaterial({
        color: 0x6c3518,
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.24
      })
    );
    woodBase.position.y = -0.07;
    woodBase.castShadow = true;
    woodBase.receiveShadow = true;
    this.group.add(woodBase);

    // طبقة اللباد كاملة حتى لا تظهر فراغات سوداء غريبة بين الحواف.
    const clothBase = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.025, length),
      new THREE.MeshStandardMaterial({ color: 0x086342, roughness: 0.98 })
    );
    clothBase.position.y = -0.012;
    clothBase.receiveShadow = true;
    this.group.add(clothBase);

    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(width, length),
      new THREE.MeshStandardMaterial({
        color: 0x08734d,
        roughness: 0.98,
        metalness: 0,
        side: THREE.DoubleSide
      })
    );
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 0.002;
    surface.receiveShadow = true;
    this.group.add(surface);

    const woodMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x8b451f,
      roughness: 0.36,
      metalness: 0.03,
      clearcoat: 0.34
    });

    // الحواف العلوية مقسمة فقط عند الجيوب، أما القاعدة الخارجية فمتصلة بالكامل.
    this.createTopRails(width, length, border, railHeight, woodMaterial);
    this.createCushions(width, length);
    this.createAllPockets(width, length);
    this.createSightDiamonds(width, length);
    this.createLegs(width, length);
  }

  createTopRails(width, length, border, height, material) {
    const cornerMouth = TABLE.CORNER_OPENING;
    const sideMouth = TABLE.SIDE_OPENING;

    // الحافتان الطويلتان: قطعتان فقط على كل جهة بسبب جيب الوسط.
    const longSegment = (width - sideMouth - cornerMouth * 2) / 2;
    const leftCenter = -sideMouth / 2 - longSegment / 2;
    const rightCenter = sideMouth / 2 + longSegment / 2;

    for (const z of [-length / 2 - border / 2, length / 2 + border / 2]) {
      this.createBox(longSegment, height, border, leftCenter, height / 2, z, material);
      this.createBox(longSegment, height, border, rightCenter, height / 2, z, material);
    }

    // الحافتان القصيرتان: قطعة واحدة بين جيبي الزاويتين، بدون أي فتحة وهمية بالمنتصف.
    const shortSegment = length - cornerMouth * 2;
    for (const x of [-width / 2 - border / 2, width / 2 + border / 2]) {
      this.createBox(border, height, shortSegment, x, height / 2, 0, material);
    }

    // قطع وصل صغيرة خلف جيوب الزوايا. تعطي إطاراً متصلاً بدون المثلثات القديمة.
    const connectorMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x713515,
      roughness: 0.40,
      clearcoat: 0.22
    });
    const connectorSize = border * 0.88;

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const connector = new THREE.Mesh(
          new THREE.BoxGeometry(connectorSize, height * 0.86, connectorSize),
          connectorMaterial
        );
        connector.position.set(
          sx * (width / 2 + border * 0.72),
          height * 0.43,
          sz * (length / 2 + border * 0.72)
        );
        connector.rotation.y = Math.PI / 4;
        connector.castShadow = true;
        connector.receiveShadow = true;
        this.group.add(connector);
      }
    }
  }

  createCushions(width, length) {
    const material = new THREE.MeshStandardMaterial({ color: 0x075438, roughness: 0.90 });
    const thickness = TABLE.CUSHION_THICKNESS;
    const height = TABLE.CUSHION_HEIGHT;
    const cornerMouth = TABLE.CORNER_OPENING;
    const sideMouth = TABLE.SIDE_OPENING;

    // مخدات الحافتين الطويلتين، مع فتحات نظيفة عند الوسط والزوايا.
    const longSegment = (width - sideMouth - cornerMouth * 2) / 2;
    const leftCenter = -sideMouth / 2 - longSegment / 2;
    const rightCenter = sideMouth / 2 + longSegment / 2;

    for (const z of [-length / 2 + thickness / 2, length / 2 - thickness / 2]) {
      this.createBox(longSegment, height, thickness, leftCenter, height / 2, z, material);
      this.createBox(longSegment, height, thickness, rightCenter, height / 2, z, material);
    }

    // مخدات الحافتين القصيرتين متصلة، ولا يوجد جيب في منتصفهما.
    const shortSegment = length - cornerMouth * 2;
    for (const x of [-width / 2 + thickness / 2, width / 2 - thickness / 2]) {
      this.createBox(thickness, height, shortSegment, x, height / 2, 0, material);
    }
  }

  createAllPockets(width, length) {
    // مركز الجيب على حافة مساحة اللعب نفسها. هذا يجعل الكرة تصل إليه فعلياً.
    const pockets = [
      { x: -width / 2, z: -length / 2, radius: TABLE.CORNER_POCKET_RADIUS, type: 'corner' },
      { x: width / 2, z: -length / 2, radius: TABLE.CORNER_POCKET_RADIUS, type: 'corner' },
      { x: -width / 2, z: length / 2, radius: TABLE.CORNER_POCKET_RADIUS, type: 'corner' },
      { x: width / 2, z: length / 2, radius: TABLE.CORNER_POCKET_RADIUS, type: 'corner' },
      { x: 0, z: -length / 2, radius: TABLE.SIDE_POCKET_RADIUS, type: 'side' },
      { x: 0, z: length / 2, radius: TABLE.SIDE_POCKET_RADIUS, type: 'side' }
    ];

    for (const pocket of pockets) {
      this.createPocket(pocket);
    }
  }

  createPocket({ x, z, radius, type }) {
    // جسم الحفرة تحت سطح الطاولة.
    const hole = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.10, radius * 1.34, 0.24, 48),
      new THREE.MeshStandardMaterial({ color: 0x010101, roughness: 1 })
    );
    hole.position.set(x, -0.09, z);
    this.group.add(hole);

    // قرص أسود على مستوى اللباد، لذلك الجيب يبدو محفوراً ولا يغطي الكرة من الأعلى.
    const openingRadius = type === 'corner' ? radius * 1.12 : radius * 1.08;
    const opening = new THREE.Mesh(
      new THREE.CircleGeometry(openingRadius, 48),
      new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide })
    );
    opening.rotation.x = -Math.PI / 2;
    opening.position.set(x, 0.006, z);
    this.group.add(opening);

    // حلقة رفيعة فقط؛ بدون الحلقات الكبيرة التي كانت تصغّر فتحة الجيب.
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(openingRadius * 0.98, 0.005, 8, 48),
      new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.78 })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(x, 0.009, z);
    this.group.add(rim);

    this.pockets.push({
      position: new THREE.Vector3(x, 0, z),
      radius,
      type,
      mouth: type === 'corner' ? TABLE.CORNER_OPENING : TABLE.SIDE_OPENING
    });
  }

  createSightDiamonds(width, length) {
    const material = new THREE.MeshStandardMaterial({ color: 0xf4e6be, roughness: 0.34 });
    const positionsX = [-0.33, -0.17, 0.17, 0.33].map((value) => value * width);
    const positionsZ = [-0.28, 0, 0.28].map((value) => value * length);

    for (const x of positionsX) {
      for (const z of [-length / 2 - TABLE.BORDER * 0.5, length / 2 + TABLE.BORDER * 0.5]) {
        const diamond = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.006, 0.015), material);
        diamond.position.set(x, TABLE.RAIL_HEIGHT + 0.004, z);
        diamond.rotation.y = Math.PI / 4;
        this.group.add(diamond);
      }
    }

    for (const z of positionsZ) {
      for (const x of [-width / 2 - TABLE.BORDER * 0.5, width / 2 + TABLE.BORDER * 0.5]) {
        const diamond = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.006, 0.027), material);
        diamond.position.set(x, TABLE.RAIL_HEIGHT + 0.004, z);
        diamond.rotation.y = Math.PI / 4;
        this.group.add(diamond);
      }
    }
  }

  createLegs(width, length) {
    const material = new THREE.MeshStandardMaterial({ color: 0x28140b, roughness: 0.66 });
    for (const x of [-width * 0.39, width * 0.39]) {
      for (const z of [-length * 0.33, length * 0.33]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.68, 0.15), material);
        leg.position.set(x, -0.53, z);
        leg.castShadow = true;
        this.group.add(leg);
      }
    }
  }

  createBox(w, h, d, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }
}
