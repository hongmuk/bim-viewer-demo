import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { 
  Layers, 
  Scissors, 
  Ruler, 
  MapPin, 
  Eye, 
  EyeOff, 
  RotateCcw, 
  AlertTriangle,
  FileText,
  MousePointer,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Layers3,
  Flame,
  CheckCircle,
  Database
} from 'lucide-react';

// High-fidelity structural H-Beam shape generator for realistic CAD modeling
const createHBeamGeometry = (width, depth, length) => {
  const shape = new THREE.Shape();
  const w = width;
  const h = depth;
  const tf = width * 0.15; // flange thickness
  const tw = width * 0.12; // web thickness
  
  shape.moveTo(-w/2, h/2);
  shape.lineTo(w/2, h/2);
  shape.lineTo(w/2, h/2 - tf);
  shape.lineTo(tw/2, h/2 - tf);
  shape.lineTo(tw/2, -h/2 + tf);
  shape.lineTo(w/2, -h/2 + tf);
  shape.lineTo(w/2, -h/2);
  shape.lineTo(-w/2, -h/2);
  shape.lineTo(-w/2, -h/2 + tf);
  shape.lineTo(-tw/2, -h/2 + tf);
  shape.lineTo(-tw/2, h/2 - tf);
  shape.lineTo(-w/2, h/2 - tf);
  shape.lineTo(-w/2, h/2);

  const extrudeSettings = {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.004,
    bevelSegments: 2,
    steps: 1
  };

  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.center(); // Center around origin
  return geo;
};

// Edge helper to draw professional razor-sharp CAD borders
const addCadEdges = (mesh, color = 0x4facfe, opacity = 0.28, threshold = 18) => {
  if (!mesh || !mesh.geometry) return;
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  const lineMat = new THREE.LineBasicMaterial({
    color: color,
    transparent: true,
    opacity: opacity,
    clippingPlanes: mesh.material.clippingPlanes || []
  });
  const line = new THREE.LineSegments(edges, lineMat);
  mesh.add(line);
};

export default function BimViewer() {
  const mountRef = useRef(null);
  
  // State for UI panels (Floating and Toggleable)
  const [activeTool, setActiveTool] = useState('select'); // 'select', 'clip', 'measure', 'markup'
  const [selectedObject, setSelectedObject] = useState(null);
  const [clippingValue, setClippingValue] = useState(0); // -15 to 15
  const [clippingAxis, setClippingAxis] = useState('X'); // 'X', 'Y', 'Z'
  const [measurements, setMeasurements] = useState([]);
  const [markups, setMarkups] = useState([
    { id: 1, title: '하자: 주차장 옹벽 균열 발생 (보수 요망)', type: 'defect', desc: 'B1층 기둥 C-3 배면 콘크리트 균열 폭 0.4mm, 깊이 약 5mm', pos: { x: -6, y: 1.2, z: 6 }, cameraPos: { x: -11, y: 3, z: 12 } },
    { id: 2, title: '간섭: 공조 덕트와 소방 주배관 간섭', type: 'clash', desc: '천장 기계 설비 존 환기 덕트 600x400 과 소방 D100 배관 간섭 확인', pos: { x: 3, y: 4.8, z: -3 }, cameraPos: { x: 8, y: 7, z: 2 } },
    { id: 3, title: '시공누락: 2층 외벽 커튼월 브래킷 결속 부족', type: 'defect', desc: '구조 검토 결과 커튼월 앵커 브래킷 용접 보강 필요 부위', pos: { x: 9.1, y: 3.5, z: 3 }, cameraPos: { x: 14, y: 5, z: 8 } }
  ]);
  const [newMarkupTitle, setNewMarkupTitle] = useState('');
  const [newMarkupDesc, setNewMarkupDesc] = useState('현장 수리 검토 요청');
  const [projectedLabels, setProjectedLabels] = useState([]);
  const [cameraMode, setCameraMode] = useState('perspective'); // 'perspective', 'orthographic'
  const viewCubeRef = useRef(null);
  const compassRef = useRef(null);
  
  // UI Panels Visible States (For maximum 3D full-screen workspace)
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [showHelp, setShowHelp] = useState(true);
  
  // Three.js instances stored in refs
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const clippingPlaneRef = useRef(null);
  
  // Highlighting selected mesh
  const lastSelectedMaterialRef = useRef(null);
  const lastSelectedMeshRef = useRef(null);

  // Measurement temporary points
  const measureStartPointRef = useRef(null);
  const tempLineRef = useRef(null);
  const tempStartSphereRef = useRef(null);

  // BIM Layer Visibility states
  const [layersVisibility, setLayersVisibility] = useState({
    terrain: true,
    structure: true,
    mep: true,
    facade: true
  });

  // Selected Floor for Level filtering (RF, 2F, 1F, B1, All)
  const [selectedFloor, setSelectedFloor] = useState('All');
  // Exploded View factor (0 to 100)
  const [explodeValue, setExplodeValue] = useState(0);
  // Collapsible accordion states for properties
  const [collapsedProps, setCollapsedProps] = useState({
    identity: false,
    dimensions: false,
    structural: false,
    georef: false
  });

  // Refs to store latest state values to avoid closure issues in pointerdown event listeners
  const activeToolRef = useRef(activeTool);
  const newMarkupTitleRef = useRef(newMarkupTitle);
  const newMarkupDescRef = useRef(newMarkupDesc);
  const markupsRef = useRef(markups);
  const measurementsRef = useRef(measurements);

  useEffect(() => { activeToolRef.current = activeTool; }, [activeTool]);
  useEffect(() => { newMarkupTitleRef.current = newMarkupTitle; }, [newMarkupTitle]);
  useEffect(() => { newMarkupDescRef.current = newMarkupDesc; }, [newMarkupDesc]);
  useEffect(() => { markupsRef.current = markups; }, [markups]);
  useEffect(() => { measurementsRef.current = measurements; }, [measurements]);

  // BIM Tree Structural Data (Autodesk / Professional style)
  const bimTreeData = [
    { id: 'terrain', name: '01. 토목 측량 (Civil Survey)', category: 'terrain', color: 'bg-emerald-500', members: ['현장 정밀 레이저 스캔 지형', '옹벽 토량 굴착 단면', '측량 기준점 01-A'] },
    { id: 'structure', name: '02. RC/철골조 (BIM Structure)', category: 'structure', color: 'bg-slate-400', members: ['B1층 기초 옹벽', '1층 H-Beam 구조 기둥망', '2층 H-Beam 구조 기둥망', '철근 콘크리트 슬래브 Slab', '지붕 격자 트러스 가더'] },
    { id: 'mep', name: '03. 기계 및 소방설비 (BIM MEP)', category: 'mep', color: 'bg-cyan-500', members: ['환기 및 공조 아연도 강판 덕트', '급수 순환 메인 배관 D150', '소방 스프링클러 배관 D100', '전선 케이블 트레이 트랙'] },
    { id: 'facade', name: '04. 외벽 커튼월 (BIM Facade)', category: 'facade', color: 'bg-blue-400', members: ['커튼월 유리 패널 그리드 100', '커튼월 유리 패널 그리드 200', '외부 알루미늄 루버 몰딩'] }
  ];

  // 1. Scene Initialization
  useEffect(() => {
    if (!mountRef.current) return;

    // --- Scene Setup ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06090f);
    scene.fog = new THREE.FogExp2(0x06090f, 0.012);
    sceneRef.current = scene;

    // --- Camera Setup ---
    const initialWidth = mountRef.current.clientWidth || window.innerWidth;
    const initialHeight = mountRef.current.clientHeight || window.innerHeight;
    
    const camera = new THREE.PerspectiveCamera(
      42, 
      initialWidth / initialHeight, 
      0.1, 
      1000
    );
    camera.position.set(24, 18, 30);
    cameraRef.current = camera;

    // --- Renderer Setup with Clipping ---
    const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
    renderer.setSize(initialWidth, initialHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true; // Enable clipping!
    mountRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // --- Controls Setup ---
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 - 0.02; // Don't clip below floor grid
    controls.minDistance = 3;
    controls.maxDistance = 120;
    controlsRef.current = controls;

    // --- Advanced Lighting for realistic CAD Look ---
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
    scene.add(ambientLight);

    // Warm main sun light
    const dirLight = new THREE.DirectionalLight(0xfff3e0, 0.95);
    dirLight.position.set(30, 50, 20);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 160;
    const d = 40;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);

    // Cyan High-tech fill light from opposite angle
    const fillLight = new THREE.DirectionalLight(0x00f2fe, 0.45);
    fillLight.position.set(-30, 20, -25);
    scene.add(fillLight);

    // Subtle floor bounce light
    const hemiLight = new THREE.HemisphereLight(0x4facfe, 0x111827, 0.25);
    scene.add(hemiLight);

    // --- Clipping Plane (X-axis cut plane) ---
    const clippingPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    clippingPlaneRef.current = clippingPlane;

    // --- Structural Reference Grids ---
    const gridHelper = new THREE.GridHelper(80, 80, 0x00f2fe, 0x111827);
    gridHelper.position.y = -2.51;
    gridHelper.material.opacity = 0.18;
    gridHelper.material.transparent = true;
    scene.add(gridHelper);

    // --- Structural Grid Axis Dashed Lines (AutoCAD / Revit Style) ---
    const structuralGridLines = new THREE.Group();
    structuralGridLines.name = 'structuralGridLines';
    
    const dashedLineMat = new THREE.LineDashedMaterial({
      color: 0x4facfe,
      dashSize: 0.6,
      gapSize: 0.3,
      opacity: 0.35,
      transparent: true,
      clippingPlanes: [clippingPlane]
    });
    
    // Column line guides along X-axis (running along Z)
    [-6, 0, 6].forEach(x => {
      const points = [new THREE.Vector3(x, -2.5, -9), new THREE.Vector3(x, -2.5, 9)];
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geo, dashedLineMat);
      line.computeLineDistances();
      structuralGridLines.add(line);
    });
    
    // Column line guides along Z-axis (running along X)
    [-6, 0, 6].forEach(z => {
      const points = [new THREE.Vector3(-9, -2.5, z), new THREE.Vector3(9, -2.5, z)];
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geo, dashedLineMat);
      line.computeLineDistances();
      structuralGridLines.add(line);
    });
    
    scene.add(structuralGridLines);

    // Clipping Plane has been defined and registered above.

    // ======================================================================
    // 🧱 대용량 BIM 및 측량 데이터 사실적 생성 (Procedural Model Generation)
    // ======================================================================

    // A. ⛰️ 정밀 등고 지형 측량 메쉬 (Lidar Terrain Mesh)
    const terrainGroup = new THREE.Group();
    terrainGroup.name = 'terrain';
    
    // 70m x 70m 범위의 정밀 지반 격자 생성
    const terrainGeo = new THREE.PlaneGeometry(70, 70, 60, 60);
    terrainGeo.rotateX(-Math.PI / 2);
    
    // 굴곡 형태의 실제 등고 지형 설계
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // 복합 사인파 노이즈로 웅장한 지형 모델 가공
      const y = Math.sin(x * 0.1) * Math.cos(z * 0.1) * 2.2 
              + Math.cos(x * 0.04) * Math.sin(z * 0.04) * 3.5 
              - 4.5;
      pos.setY(i, y);
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0x131924,
      roughness: 0.85,
      metalness: 0.15,
      flatShading: true,
      clippingPlanes: [clippingPlane],
      side: THREE.DoubleSide
    });
    
    // 공학적 느낌을 배가하는 에메랄드/시안 등고 와이어프레임 레이어
    const terrainWireMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
      clippingPlanes: [clippingPlane]
    });

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    terrainMesh.name = '현장 정밀 레이저 스캔 지형';
    terrainMesh.userData = { category: 'terrain', spec: 'LIDAR Pointcloud Mesh 가공 데이터', area: '4,900 ㎡', accuracy: '오차범위 ±5mm 이내' };
    terrainGroup.add(terrainMesh);

    const terrainWire = new THREE.Mesh(terrainGeo, terrainWireMat);
    terrainWire.position.y += 0.02; // z-fighting 방지
    terrainGroup.add(terrainWire);
    
    // 흙을 파낸 옹벽 단면도 (Excavation Dike Wall) 가상 배치
    const excavationGeo = new THREE.BoxGeometry(26, 4, 26);
    const excavationMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.9,
      metalness: 0.05,
      clippingPlanes: [clippingPlane]
    });
    const excavation = new THREE.Mesh(excavationGeo, excavationMat);
    excavation.position.set(0, -4.5, 0);
    excavation.name = '옹벽 토량 굴착 단면';
    excavation.userData = { category: 'terrain', spec: '굴착량: 2,704 ㎥', method: '흙막이 가시설(H-pile+토류판)' };
    terrainGroup.add(excavation);

    scene.add(terrainGroup);

    // B. 🏢 웅장한 격자형 H-Beam 철골조 & 콘크리트 슬래브 (BIM Structure)
    const structureGroup = new THREE.Group();
    structureGroup.name = 'structure';

    // Materials
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.85,
      clippingPlanes: [clippingPlane]
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.8,
      metalness: 0.1,
      clippingPlanes: [clippingPlane]
    });

    // 1) 3x3 격자 기둥망 배치 (수십 개의 기둥이 수놓인 거대 철골 구조체)
    const gridSpacing = 6; // m
    const columnHeight = 9.5; // m
    const columnCount = 3;

    for (let cx = -1; cx <= 1; cx++) {
      for (let cz = -1; cz <= 1; cz++) {
        const x = cx * gridSpacing;
        const z = cz * gridSpacing;

        // 수직 기둥 (High-fidelity Extruded H-Beam Columns instead of basic boxes!)
        const colGeo = createHBeamGeometry(0.48, 0.48, columnHeight);
        colGeo.rotateX(Math.PI / 2); // Rotate extrusion to stand vertically along Y-axis
        const colMesh = new THREE.Mesh(colGeo, steelMat);
        colMesh.position.set(x, columnHeight / 2 - 2.5, z);
        colMesh.castShadow = true;
        colMesh.receiveShadow = true;
        colMesh.name = `1층 H-Beam 구조 기둥 (${cx + 1},${cz + 1})`;
        colMesh.userData = { 
          category: 'structure', 
          spec: 'H-Beam 350x300x12x19', 
          material: 'SM490 (고강도 구조용 강재)', 
          height: columnHeight + 'm',
          load: '설계 허용 하중 1,200 kN' 
        };
        addCadEdges(colMesh, 0x00f2fe, 0.45);
        structureGroup.add(colMesh);

        // 기둥 상단 브래킷 연결판 디테일
        const bracketGeo = new THREE.BoxGeometry(0.8, 0.15, 0.8);
        const bracket = new THREE.Mesh(bracketGeo, steelMat);
        bracket.position.set(x, columnHeight - 2.5, z);
        addCadEdges(bracket, 0x00f2fe, 0.35);
        structureGroup.add(bracket);
      }
    }

    // 2) 가로 및 세로 수평 보 프레임망 (High-fidelity Extruded H-Beam Girders Grid)
    const createHorizontalBeam = (length, x, y, z, isZAxis, name) => {
      // Extruded H profile for structural realism
      const beamGeo = createHBeamGeometry(0.28, 0.42, length);
      const beamMesh = new THREE.Mesh(beamGeo, steelMat);
      beamMesh.position.set(x, y, z);
      if (!isZAxis) {
        beamMesh.rotation.y = Math.PI / 2;
      }
      beamMesh.castShadow = true;
      beamMesh.receiveShadow = true;
      beamMesh.name = name;
      beamMesh.userData = { category: 'structure', spec: 'H-Beam 400x200x8x13', material: 'SM490', length: length + 'm' };
      addCadEdges(beamMesh, 0x00f2fe, 0.45);
      structureGroup.add(beamMesh);
    };

    // 1층, 2층, 지붕 천장에 촘촘하게 크로스 빔 프레임망 얽어매기
    const heights = [1.2, 5.0, 7.0]; // 각 보 높이
    heights.forEach((y, hIdx) => {
      // X축 수평 보
      for (let cz = -1; cz <= 1; cz++) {
        const z = cz * gridSpacing;
        createHorizontalBeam(12.6, 0, y, z, false, `${hIdx + 1}층 메인 가더 빔 X축-Line ${cz+2}`);
      }
      // Z축 수평 보
      for (let cx = -1; cx <= 1; cx++) {
        const x = cx * gridSpacing;
        createHorizontalBeam(12.6, x, y, 0, true, `${hIdx + 1}층 메인 가더 빔 Z축-Line ${cx+2}`);
      }
    });

    // 2-1) 지붕 철골 가새 Truss Brace (Roof Diagonal Structural X-Bracings for premium detail)
    const braceMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.8,
      clippingPlanes: [clippingPlane]
    });
    const addDiagonalBrace = (p1, p2, name) => {
      const v1 = new THREE.Vector3(p1.x, p1.y, p1.z);
      const v2 = new THREE.Vector3(p2.x, p2.y, p2.z);
      const distance = v1.distanceTo(v2);
      
      const braceGeo = new THREE.CylinderGeometry(0.08, 0.08, distance, 8);
      const braceMesh = new THREE.Mesh(braceGeo, braceMat);
      
      // Position at midpoint
      const midPoint = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);
      braceMesh.position.copy(midPoint);
      
      // Rotate cylinder to point from p1 to p2
      const direction = new THREE.Vector3().subVectors(v2, v1).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      braceMesh.quaternion.setFromUnitVectors(up, direction);
      
      braceMesh.castShadow = true;
      braceMesh.name = name;
      braceMesh.userData = { category: 'structure', spec: '지붕 강관 트러스 파이프 D160x8', material: 'SM490', length: distance.toFixed(2) + 'm' };
      structureGroup.add(braceMesh);
    };

    // Add diagonal truss braces connecting columns between y=5.0 and y=7.0
    addDiagonalBrace({ x: -6, y: 5.0, z: -6 }, { x: 0, y: 7.0, z: -6 }, '지붕 철골 가새 Truss Brace A');
    addDiagonalBrace({ x: 0, y: 5.0, z: -6 }, { x: -6, y: 7.0, z: -6 }, '지붕 철골 가새 Truss Brace B');
    addDiagonalBrace({ x: 0, y: 5.0, z: -6 }, { x: 6, y: 7.0, z: -6 }, '지붕 철골 가새 Truss Brace C');
    addDiagonalBrace({ x: 6, y: 5.0, z: -6 }, { x: 0, y: 7.0, z: -6 }, '지붕 철골 가새 Truss Brace D');
    addDiagonalBrace({ x: -6, y: 5.0, z: 6 }, { x: 0, y: 7.0, z: 6 }, '지붕 철골 가새 Truss Brace E');
    addDiagonalBrace({ x: 0, y: 5.0, z: 6 }, { x: -6, y: 7.0, z: 6 }, '지붕 철골 가새 Truss Brace F');
    addDiagonalBrace({ x: 0, y: 5.0, z: 6 }, { x: 6, y: 7.0, z: 6 }, '지붕 철골 가새 Truss Brace G');
    addDiagonalBrace({ x: 6, y: 5.0, z: 6 }, { x: 0, y: 7.0, z: 6 }, '지붕 철골 가새 Truss Brace H');

    // 3) 기초 옹벽 벽체 (Concrete Foundations)
    const foundationGeo = new THREE.BoxGeometry(13.5, 3.2, 13.5);
    const foundationMesh = new THREE.Mesh(foundationGeo, concreteMat);
    foundationMesh.position.set(0, -4.1, 0);
    foundationMesh.castShadow = true;
    foundationMesh.receiveShadow = true;
    foundationMesh.name = 'B1층 기초 옹벽';
    foundationMesh.userData = { category: 'structure', spec: '매트 기초 및 RC 기초벽 두께 400', concrete: '25-24-150 강도 보장', volume: '583 ㎥' };
    addCadEdges(foundationMesh, 0x94a3b8, 0.3);
    structureGroup.add(foundationMesh);

    // 4) 각 층 슬래브 Slab (Concrete Slabs)
    const floorHeights = [1.5, 5.2];
    floorHeights.forEach((h, idx) => {
      const slabGeo = new THREE.BoxGeometry(13, 0.22, 13);
      const slabMesh = new THREE.Mesh(slabGeo, concreteMat);
      slabMesh.position.set(0, h, 0);
      slabMesh.castShadow = true;
      slabMesh.receiveShadow = true;
      slabMesh.name = `${idx + 1}층 슬래브 Slab`;
      slabMesh.userData = { category: 'structure', spec: '철근 콘크리트 슬래브 T210', concrete: 'C24 일반 콘크리트', steelBar: 'HD13@150 복배근' };
      addCadEdges(slabMesh, 0x94a3b8, 0.3);
      structureGroup.add(slabMesh);
    });

    structureGroup.traverse(child => {
      if (child.isMesh && child.name !== 'B1층 기초 옹벽' && !child.name.includes('슬래브')) {
        child.clippingPlanes = [clippingPlane];
      }
    });

    scene.add(structureGroup);

    // C. ⚙️ 조밀하고 사실적인 기계/공조/소방 주배관망 (BIM MEP Systems)
    const mepGroup = new THREE.Group();
    mepGroup.name = 'mep';

    // 1) 📦 거대한 은빛 아연도 강판 공조 덕트 라인 (Duct System with joints/collars!)
    const ductMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.15,
      metalness: 0.9,
      clippingPlanes: [clippingPlane]
    });

    const createAirDuct = (width, height, length, x, y, z, isZAxis, name) => {
      const ductGeo = new THREE.BoxGeometry(width, height, length);
      const ductMesh = new THREE.Mesh(ductGeo, ductMat);
      ductMesh.position.set(x, y, z);
      if (!isZAxis) {
        ductMesh.rotation.y = Math.PI / 2;
      }
      ductMesh.castShadow = true;
      ductMesh.name = name;
      ductMesh.userData = { category: 'mep', spec: '600x400 아연도 사각 덕트', system: '냉난방 공조 환기 주덕트', insulation: '그라스울 T25 알루미늄 박판 마감' };
      addCadEdges(ductMesh, 0xffffff, 0.3, 15);
      mepGroup.add(ductMesh);

      // 덕트 고정용 지지 행거 벨트 철제 프레임 추가 (디테일 업!)
      const hangerGeo = new THREE.BoxGeometry(width + 0.15, 0.05, 0.05);
      const hangerMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.9 });
      const hanger = new THREE.Mesh(hangerGeo, hangerMat);
      hanger.position.set(x, y - height / 2 - 0.05, z);
      addCadEdges(hanger, 0x000000, 0.2);
      mepGroup.add(hanger);

      // HVAC Duct joint flanges (collars) every 2.5 meters for micro-realism!
      const numFlanges = Math.floor(length / 2.5);
      const flangeGeo = new THREE.BoxGeometry(width + 0.04, height + 0.04, 0.04);
      const flangeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.2, metalness: 0.8 });
      for (let i = 0; i <= numFlanges; i++) {
        const offset = -length / 2 + (i * 2.5);
        const flangeMesh = new THREE.Mesh(flangeGeo, flangeMat);
        if (isZAxis) {
          flangeMesh.position.set(x, y, z + offset);
        } else {
          flangeMesh.position.set(x + offset, y, z);
        }
        flangeMesh.clippingPlanes = [clippingPlane];
        addCadEdges(flangeMesh, 0xffffff, 0.2, 15);
        mepGroup.add(flangeMesh);
      }
    };

    // 1층 천장을 가르는 주덕트 격자망 배치
    createAirDuct(0.7, 0.5, 12, -2, 4.4, 0, true, '1층 환기 및 공조 아연도 강판 덕트 A');
    createAirDuct(0.7, 0.5, 12, 0, 4.4, -2, false, '1층 환기 및 공조 아연도 강판 덕트 B');

    // 2) 💧 급수 순환 배관 라인 (D150 Cyan Steel Pipe with functional gate valve & gauge!)
    const pipeWaterMat = new THREE.MeshStandardMaterial({
      color: 0x00d2fc,
      roughness: 0.1,
      metalness: 0.95,
      emissive: 0x00f2fe,
      emissiveIntensity: 0.15,
      clippingPlanes: [clippingPlane]
    });

    const createWaterPipeSegment = (radius, length, x, y, z, rx, ry, rz, name) => {
      const pipeGeo = new THREE.CylinderGeometry(radius, radius, length, 16);
      const pipeMesh = new THREE.Mesh(pipeGeo, pipeWaterMat);
      pipeMesh.position.set(x, y, z);
      pipeMesh.rotation.set(rx, ry, rz);
      pipeMesh.castShadow = true;
      pipeMesh.name = name;
      pipeMesh.userData = { category: 'mep', spec: 'D150 백관 탄소강관', system: '급수 공급/환수 메인 루프 배관', pressure: '1.6 MPa (중고압 설계)' };
      addCadEdges(pipeMesh, 0xffffff, 0.25, 20);
      mepGroup.add(pipeMesh);

      // Add a detailed red handwheel gate valve on water pipe segment A for amazing CAD realism!
      if (name.includes('A')) {
        const valveGroup = new THREE.Group();
        valveGroup.position.set(x, y, z + 1); // Offset along the pipe
        
        // Valve main body
        const bodyGeo = new THREE.SphereGeometry(radius * 1.8, 16, 16);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.8, roughness: 0.2 });
        const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
        valveGroup.add(bodyMesh);
        
        // Valve stem (pipe segment sticking up)
        const stemGeo = new THREE.CylinderGeometry(radius * 0.4, radius * 0.4, radius * 1.5, 8);
        const stemMesh = new THREE.Mesh(stemGeo, bodyMat);
        stemMesh.position.y = radius * 1.5;
        valveGroup.add(stemMesh);
        
        // Valve handwheel (ring torus)
        const wheelGeo = new THREE.TorusGeometry(radius * 1.3, radius * 0.2, 8, 24);
        const wheelMesh = new THREE.Mesh(wheelGeo, bodyMat);
        wheelMesh.rotation.x = Math.PI / 2;
        wheelMesh.position.y = radius * 2.2;
        valveGroup.add(wheelMesh);
        
        valveGroup.traverse(child => {
          if (child.isMesh) child.clippingPlanes = [clippingPlane];
        });
        mepGroup.add(valveGroup);

        // Add a small pressure gauge as well!
        const gaugeGroup = new THREE.Group();
        gaugeGroup.position.set(x, y, z - 1.5);
        
        const gaugeStem = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, radius * 1.2, 8), new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.9 }));
        gaugeStem.position.y = radius * 0.6;
        gaugeGroup.add(gaugeStem);

        const gaugeDial = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.7, radius * 0.7, radius * 0.3, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1 }));
        gaugeDial.rotation.x = Math.PI / 2;
        gaugeDial.position.y = radius * 1.3;
        gaugeGroup.add(gaugeDial);

        gaugeGroup.traverse(child => {
          if (child.isMesh) child.clippingPlanes = [clippingPlane];
        });
        mepGroup.add(gaugeGroup);
      }
    };

    // 지반 B1 및 1층을 수직/수평 관통하는 급수 루프관
    createWaterPipeSegment(0.12, 10, -5.4, 2, -2, Math.PI / 2, 0, 0, '급수 순환 메인 배관 D150 A');
    createWaterPipeSegment(0.12, 8, -2, 2, -5.4, 0, 0, Math.PI / 2, '급수 순환 메인 배관 D150 B');
    createWaterPipeSegment(0.12, 6, -5.4, -1, -2, 0, 0, 0, '지하 입상 급수 배관');

    // 3) 🔥 소방 스프링클러 배관 라인 (D100 Red Steel Pipe)
    const pipeFireMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.1,
      metalness: 0.92,
      emissive: 0xef4444,
      emissiveIntensity: 0.1,
      clippingPlanes: [clippingPlane]
    });

    const createFirePipeSegment = (radius, length, x, y, z, rx, ry, rz, name) => {
      const pipeGeo = new THREE.CylinderGeometry(radius, radius, length, 16);
      const pipeMesh = new THREE.Mesh(pipeGeo, pipeFireMat);
      pipeMesh.position.set(x, y, z);
      pipeMesh.rotation.set(rx, ry, rz);
      pipeMesh.castShadow = true;
      pipeMesh.name = name;
      pipeMesh.userData = { category: 'mep', spec: 'D100 일반 소방용 압력배관강관', system: '소방 스프링클러 주관 분기망', standard: 'KSD 3507 국산 강관 일체' };
      addCadEdges(pipeMesh, 0xffffff, 0.25, 20);
      mepGroup.add(pipeMesh);
    };

    // 천장을 가로지르는 웅장한 소방관망 분기
    for (let cz = -1; cz <= 1; cz++) {
      const z = cz * gridSpacing + 1;
      createFirePipeSegment(0.08, 12, 3, 4.8, z, Math.PI / 2, 0, 0, `소방 스프링클러 배관 D100 - Line ${cz+2}`);
    }

    scene.add(mepGroup);

    // D. 🪟 현대적인 커튼월 기하 구조 패널 (BIM Facade Glass & Louvers)
    const facadeGroup = new THREE.Group();
    facadeGroup.name = 'facade';

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x00f2fe,
      transparent: true,
      opacity: 0.28,
      roughness: 0.05,
      metalness: 0.95,
      transmission: 0.75,
      ior: 1.55,
      side: THREE.DoubleSide,
      clippingPlanes: [clippingPlane]
    });

    // 1층, 2층 사면 외벽을 둘러싸는 고정밀 유리창 패널 프레임망 구현
    const makeFacadeSide = (width, height, px, py, pz, rotY, baseName) => {
      const sideGroup = new THREE.Group();
      
      // 알루미늄 몰딩 프레임
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.8 });
      const frameGeo = new THREE.BoxGeometry(width, 0.08, 0.08);
      const frameTop = new THREE.Mesh(frameGeo, frameMat);
      frameTop.position.set(0, height/2, 0);
      addCadEdges(frameTop, 0x00f2fe, 0.3);
      sideGroup.add(frameTop);

      const frameBottom = new THREE.Mesh(frameGeo, frameMat);
      frameBottom.position.set(0, -height/2, 0);
      addCadEdges(frameBottom, 0x00f2fe, 0.3);
      sideGroup.add(frameBottom);

      // Glass Sheet
      const sheetGeo = new THREE.PlaneGeometry(width - 0.1, height - 0.1);
      const sheet = new THREE.Mesh(sheetGeo, glassMat);
      sheet.name = baseName;
      sheet.userData = { category: 'facade', spec: 'T28 로이(Low-E) 아르곤 가스 충전 복층유리', uValue: '1.14 W/㎡K (에너지절약 등급 적합)', soundProof: '35 dB 차음 성능 보장' };
      sideGroup.add(sheet);

      sideGroup.position.set(px, py, pz);
      sideGroup.rotation.y = rotY;
      facadeGroup.add(sideGroup);
    };

    // 1층 사면 글래스 패널 그리드
    makeFacadeSide(12, 3.4, 0, 3.25, -6.05, 0, '커튼월 유리 패널 그리드 101');
    makeFacadeSide(12, 3.4, 0, 3.25, 6.05, 0, '커튼월 유리 패널 그리드 102');
    makeFacadeSide(12, 3.4, -6.05, 3.25, 0, Math.PI / 2, '커튼월 유리 패널 그리드 103');
    makeFacadeSide(12, 3.4, 6.05, 3.25, 0, Math.PI / 2, '커튼월 유리 패널 그리드 104');

    scene.add(facadeGroup);

    // Store original positions of all meshes in the scene for the Exploded View feature
    scene.traverse(child => {
      if (child.isMesh && child.name && !child.name.includes('GridHelper') && !child.isMarkupPin) {
        child.userData.origPosition = child.position.clone();
      }
    });

    // --- Add Existing Markup Pin spheres to the scene ---
    const drawMarkupPins = () => {
      // Remove old markup pins if they exist to avoid duplication
      const existingPins = scene.getObjectsByProperty('isMarkupPin', true);
      existingPins.forEach(p => scene.remove(p));

      markups.forEach(mu => {
        // Create professional multi-layer warning beacon
        const pinGroup = new THREE.Group();
        pinGroup.position.set(mu.pos.x, mu.pos.y, mu.pos.z);
        pinGroup.isMarkupPin = true;
        pinGroup.markupId = mu.id;

        const pinGeo = new THREE.SphereGeometry(0.3, 16, 16);
        const pinColor = mu.type === 'defect' ? 0xef4444 : 0xf59e0b;
        const pinMat = new THREE.MeshBasicMaterial({
          color: pinColor,
          transparent: true,
          opacity: 0.95
        });
        const pinMesh = new THREE.Mesh(pinGeo, pinMat);
        pinGroup.add(pinMesh);
        
        // Inner white solid glowing core
        const coreGeo = new THREE.SphereGeometry(0.12, 8, 8);
        const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const core = new THREE.Mesh(coreGeo, coreMat);
        pinMesh.add(core);
        
        // Outer tech ring wireframe
        const outerGeo = new THREE.RingGeometry(0.42, 0.48, 16);
        const outerMat = new THREE.MeshBasicMaterial({
          color: pinColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.6
        });
        const outerRing = new THREE.Mesh(outerGeo, outerMat);
        outerRing.rotation.x = Math.PI / 2;
        pinGroup.add(outerRing);
        
        scene.add(pinGroup);
      });
    };
    drawMarkupPins();

    // --- Animation loop ---
    let animationFrameId;
    const lastCamPos = new THREE.Vector3();
    const lastTarget = new THREE.Vector3();
    let lastLabelsCount = 0;

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      
      // Update controls
      controls.update();
      
      // Pulse effects on markup pins in scene
      scene.traverse((obj) => {
        if (obj.isMarkupPin) {
          const time = Date.now() * 0.0035;
          // Scale pulse
          obj.scale.setScalar(1 + Math.sin(time) * 0.12);
          // Rotate warning tech rings
          if (obj.children[1]) {
            obj.children[1].rotation.z += 0.015;
          }
        }
      });

      // Calculate projected 2D coordinates for HTML labels
      const activeCam = cameraRef.current || camera;
      const camChanged = !lastCamPos.equals(activeCam.position);
      const targetChanged = !lastTarget.equals(controls.target);
      const labelsCount = markupsRef.current.length + measurementsRef.current.length;
      const countChanged = labelsCount !== lastLabelsCount;

      if (camChanged || targetChanged || countChanged) {
        lastCamPos.copy(activeCam.position);
        lastTarget.copy(controls.target);
        lastLabelsCount = labelsCount;

        const labels = [];
        const width = mountRef.current?.clientWidth || window.innerWidth;
        const height = mountRef.current?.clientHeight || window.innerHeight;

        // 1. Project Markups
        markupsRef.current.forEach(mu => {
          const tempV = new THREE.Vector3(mu.pos.x, mu.pos.y, mu.pos.z);
          tempV.project(activeCam);
          if (tempV.z <= 1) {
            const x = (tempV.x * 0.5 + 0.5) * width;
            const y = (-(tempV.y * 0.5) + 0.5) * height;
            labels.push({
              id: mu.id,
              type: 'markup',
              title: mu.title,
              muType: mu.type,
              x: x,
              y: y,
              raw: mu
            });
          }
        });

        // 2. Project Measurements
        measurementsRef.current.forEach((m, idx) => {
          const midX = (m.start.x + m.end.x) / 2;
          const midY = (m.start.y + m.end.y) / 2;
          const midZ = (m.start.z + m.end.z) / 2;
          const tempV = new THREE.Vector3(midX, midY, midZ);
          tempV.project(activeCam);
          if (tempV.z <= 1) {
            const x = (tempV.x * 0.5 + 0.5) * width;
            const y = (-(tempV.y * 0.5) + 0.5) * height;
            labels.push({
              id: m.id,
              type: 'measure',
              title: m.value,
              index: idx + 1,
              x: x,
              y: y
            });
          }
        });

        // 3. Project Structural Axis Bubbles (AutoCAD / Revit Style)
        const axisBubbles = [
          { id: 'grid-x-1', label: 'X1', pos: { x: -6, y: -2.5, z: 8.5 } },
          { id: 'grid-x-2', label: 'X2', pos: { x: 0, y: -2.5, z: 8.5 } },
          { id: 'grid-x-3', label: 'X3', pos: { x: 6, y: -2.5, z: 8.5 } },
          { id: 'grid-y-1', label: 'Y1', pos: { x: -8.5, y: -2.5, z: -6 } },
          { id: 'grid-y-2', label: 'Y2', pos: { x: -8.5, y: -2.5, z: 0 } },
          { id: 'grid-y-3', label: 'Y3', pos: { x: -8.5, y: -2.5, z: 6 } },
        ];
        axisBubbles.forEach(ab => {
          const tempV = new THREE.Vector3(ab.pos.x, ab.pos.y, ab.pos.z);
          tempV.project(activeCam);
          if (tempV.z <= 1) {
            const x = (tempV.x * 0.5 + 0.5) * width;
            const y = (-(tempV.y * 0.5) + 0.5) * height;
            labels.push({
              id: ab.id,
              type: 'axis',
              title: ab.label,
              x: x,
              y: y
            });
          }
        });

        setProjectedLabels(labels);
      }

      // Rotate ViewCube DOM Element dynamically in real-time
      if (viewCubeRef.current && activeCam) {
        const euler = new THREE.Euler();
        euler.setFromQuaternion(activeCam.quaternion, 'YXZ');
        const rx = (euler.x * (180 / Math.PI)).toFixed(1);
        const ry = (euler.y * (180 / Math.PI)).toFixed(1);
        const rz = (euler.z * (180 / Math.PI)).toFixed(1);
        viewCubeRef.current.style.transform = `rotateX(${-rx}deg) rotateY(${-ry}deg) rotateZ(${-rz}deg)`;
      }

      // Rotate Compass SVG elements dynamically in real-time
      if (compassRef.current && activeCam) {
        const dir = new THREE.Vector3();
        activeCam.getWorldDirection(dir);
        const bearingRad = Math.atan2(dir.x, dir.z);
        const bearingDeg = (bearingRad * (180 / Math.PI)).toFixed(0);
        compassRef.current.style.transform = `rotate(${-bearingDeg}deg)`;
      }

      renderer.render(scene, activeCam);
    };
    animate();

    // --- Resize handler ---
    const handleResize = () => {
      if (!mountRef.current || !renderer || !cameraRef.current) return;
      const w = mountRef.current.clientWidth || window.innerWidth;
      const h = mountRef.current.clientHeight || window.innerHeight;
      const activeCam = cameraRef.current;
      
      if (activeCam.isPerspectiveCamera) {
        activeCam.aspect = w / h;
        activeCam.updateProjectionMatrix();
      } else {
        const d = activeCam.position.distanceTo(controlsRef.current.target) * 0.45;
        const aspect = w / h;
        activeCam.left = -d * aspect;
        activeCam.right = d * aspect;
        activeCam.top = d;
        activeCam.bottom = -d;
        activeCam.updateProjectionMatrix();
      }
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    
    // OrbitControls 이 가로채는 돔 이벤트를 우회하기 위해 canvas에 직접 pointerdown 리스너 부착
    const canvasElement = renderer.domElement;
    canvasElement.addEventListener('pointerdown', handleCanvasClick);
    
    // 강제 초기 렌더 보정 (레이아웃 돔 렌더링 지연 시간 고려)
    const resizeTimeout = setTimeout(handleResize, 150);

    // Clean up on unmount
    return () => {
      clearTimeout(resizeTimeout);
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      if (canvasElement) {
        canvasElement.removeEventListener('pointerdown', handleCanvasClick);
      }
      if (mountRef.current && renderer.domElement) {
        mountRef.current.removeChild(renderer.domElement);
      }
      
      // Dispose resources
      terrainGeo.dispose();
      terrainMat.dispose();
      terrainWireMat.dispose();
      steelMat.dispose();
      concreteMat.dispose();
      pipeWaterMat.dispose();
      pipeFireMat.dispose();
      glassMat.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Sync Layer Visibility & Selected Floor Level Filtering with Three.js Groups
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // First toggle visibility of top-level groups based on layersVisibility state
    Object.keys(layersVisibility).forEach(key => {
      const group = scene.getObjectByName(key);
      if (group) {
        group.visible = layersVisibility[key];
      }
    });

    // If a specific floor is selected, traverse and filter individual meshes
    const terrainGroup = scene.getObjectByName('terrain');
    const structureGroup = scene.getObjectByName('structure');
    const mepGroup = scene.getObjectByName('mep');
    const facadeGroup = scene.getObjectByName('facade');
    const groups = [terrainGroup, structureGroup, mepGroup, facadeGroup];

    groups.forEach(group => {
      if (!group) return;
      group.children.forEach(mesh => {
        // If parent group itself is invisible, keep child hidden
        const isGroupVisible = layersVisibility[group.name];
        if (!isGroupVisible) {
          mesh.visible = false;
          return;
        }

        // If 'All' floors is selected, all items in visible layers are visible
        if (selectedFloor === 'All') {
          mesh.visible = true;
          return;
        }

        // Determine which floor this mesh belongs to
        let meshFloor = 'All';
        const y = mesh.position.y;
        
        // Match by name or position
        if (mesh.name.includes('B1층') || mesh.name.includes('지하') || mesh.name.includes('지형') || mesh.name.includes('옹벽')) {
          meshFloor = 'B1';
        } else if (mesh.name.includes('1층') || mesh.name.includes('101') || mesh.name.includes('102') || mesh.name.includes('103') || mesh.name.includes('104')) {
          meshFloor = '1F';
        } else if (mesh.name.includes('2층') || (y > 1.3 && y <= 5.5 && !mesh.name.includes('지붕') && !mesh.name.includes('3층'))) {
          meshFloor = '2F';
        } else if (mesh.name.includes('지붕') || mesh.name.includes('3층') || y > 5.5) {
          meshFloor = 'Roof';
        } else {
          // Fallback height ranges
          if (y < 0) {
            meshFloor = 'B1';
          } else if (y >= 0 && y <= 3.5) {
            meshFloor = '1F';
          } else if (y > 3.5 && y <= 6.5) {
            meshFloor = '2F';
          } else {
            meshFloor = 'Roof';
          }
        }

        mesh.visible = (meshFloor === selectedFloor);
      });
    });

    if (rendererRef.current && cameraRef.current) {
      rendererRef.current.render(scene, cameraRef.current);
    }
  }, [layersVisibility, selectedFloor]);

  // 2B. Sync Exploded View with Mesh positions dynamically
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const factor = explodeValue / 100; // 0 to 1

    scene.traverse(mesh => {
      if (mesh.isMesh && mesh.userData && mesh.userData.origPosition) {
        const orig = mesh.userData.origPosition;
        const dir = new THREE.Vector3();

        if (mesh.name.includes('지붕') || mesh.name.includes('3층') || mesh.name.includes('Truss') || mesh.name.includes('가새')) {
          dir.set(0, 8, 0); // Fly high up
        } else if (mesh.name.includes('2층 슬래브') || mesh.name.includes('2층 H-Beam') || mesh.name.includes('2층 메인')) {
          dir.set(0, 4, 0); // Fly up
        } else if (mesh.name.includes('1층 슬래브') || mesh.name.includes('1층 메인')) {
          dir.set(0, 1.8, 0); // Fly slightly up
        } else if (mesh.name.includes('B1층') || mesh.name.includes('기초') || mesh.name.includes('옹벽')) {
          dir.set(0, -3, 0); // Fly downwards
        } else if (mesh.name.includes('지형')) {
          dir.set(0, -5, 0); // Ground goes deep down
        } else if (mesh.name.includes('커튼월') || mesh.name.includes('유리') || mesh.name.includes('프레임')) {
          const radialDir = new THREE.Vector3(orig.x, 0, orig.z).normalize();
          dir.copy(radialDir).multiplyScalar(5);
        } else if (mesh.userData.category === 'mep') {
          const radialDir = new THREE.Vector3(orig.x, 0, orig.z).normalize();
          dir.copy(radialDir).multiplyScalar(3.5).add(new THREE.Vector3(0, 1, 0));
        } else {
          const radialDir = new THREE.Vector3(orig.x, 0, orig.z).normalize();
          dir.copy(radialDir).multiplyScalar(2.5);
        }

        mesh.position.copy(orig).addScaledVector(dir, factor);
      }
    });

    if (rendererRef.current && cameraRef.current) {
      rendererRef.current.render(scene, cameraRef.current);
    }
  }, [explodeValue]);

  // 3. Sync Section/Clipping slider value and axis normal dynamically
  useEffect(() => {
    if (clippingPlaneRef.current) {
      clippingPlaneRef.current.constant = clippingValue;
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    }
  }, [clippingValue]);

  useEffect(() => {
    if (clippingPlaneRef.current) {
      if (clippingAxis === 'X') {
        clippingPlaneRef.current.normal.set(-1, 0, 0);
      } else if (clippingAxis === 'Y') {
        clippingPlaneRef.current.normal.set(0, -1, 0);
      } else if (clippingAxis === 'Z') {
        clippingPlaneRef.current.normal.set(0, 0, -1);
      }
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    }
  }, [clippingAxis]);

  // 4. Clean up temporary measurement elements when tool changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (activeTool !== 'measure') {
      if (tempStartSphereRef.current) {
        scene.remove(tempStartSphereRef.current);
        tempStartSphereRef.current = null;
      }
      if (tempLineRef.current) {
        scene.remove(tempLineRef.current);
        tempLineRef.current = null;
      }
      measureStartPointRef.current = null;
    }
  }, [activeTool]);

  // 5. Handle Click on Three.js Canvas (Raycasting for Select, Measure, and Markup Pin creation)
  const handleCanvasClick = (e) => {
    if (!rendererRef.current || !cameraRef.current || !sceneRef.current) return;
    
    const rect = rendererRef.current.domElement.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x, y), cameraRef.current);

    // Intersect terrain, structures, pipes, and glass facade
    const visibleObjects = [];
    sceneRef.current.children.forEach(child => {
      if (child.visible && (child.name === 'terrain' || child.name === 'structure' || child.name === 'mep' || child.name === 'facade')) {
        visibleObjects.push(...child.children);
      }
    });

    // Also intersect existing markup pins
    const markupPins = sceneRef.current.children.filter(c => c.isMarkupPin);

    // recursive: true 로 설정하여 하위 그룹의 개별 메쉬까지 완전히 교차 판독하도록 강제화
    const intersects = raycaster.intersectObjects([...visibleObjects, ...markupPins], true);

    if (intersects.length > 0) {
      const hit = intersects[0];
      
      // Case A: Clicked on a Markup Pin
      if (hit.object.isMarkupPin || (hit.object.parent && hit.object.parent.isMarkupPin)) {
        const targetPin = hit.object.isMarkupPin ? hit.object : hit.object.parent;
        const found = markupsRef.current.find(m => m.id === targetPin.markupId);
        if (found) {
          setSelectedObject({
            name: found.title,
            isMarkup: true,
            type: found.type,
            desc: found.desc,
            pos: `X: ${found.pos.x.toFixed(2)}, Y: ${found.pos.y.toFixed(2)}, Z: ${found.pos.z.toFixed(2)}`
          });
          
          // Animate camera to markup
          focusCamera(found.pos, found.cameraPos);
          return;
        }
      }

      // Case B: Measuring Tool is Active
      if (activeToolRef.current === 'measure') {
        const point = hit.point;
        
        if (!measureStartPointRef.current) {
          // First point of measurement
          measureStartPointRef.current = point.clone();
          
          // Draw starting point sphere
          const sphGeo = new THREE.SphereGeometry(0.12, 16, 16);
          const sphMat = new THREE.MeshBasicMaterial({ color: 0x00f2fe, depthTest: false });
          const sphMesh = new THREE.Mesh(sphGeo, sphMat);
          sphMesh.position.copy(point);
          sceneRef.current.add(sphMesh);
          tempStartSphereRef.current = sphMesh;
        } else {
          // Second point of measurement
          const endPoint = point.clone();
          const distance = measureStartPointRef.current.distanceTo(endPoint);
          
          // Save measurement
          const newMeasure = {
            id: Date.now(),
            start: measureStartPointRef.current.clone(),
            end: endPoint,
            value: (distance * 2.5).toFixed(2) + ' m'
          };
          setMeasurements(prev => [...prev, newMeasure]);

          // Draw finalized measurement line in 3D
          const points = [measureStartPointRef.current, endPoint];
          const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
          const lineMat = new THREE.LineBasicMaterial({ color: 0x00f2fe, linewidth: 2, depthTest: false });
          const line = new THREE.Line(lineGeo, lineMat);
          sceneRef.current.add(line);

          // Clear temporary markers
          if (tempStartSphereRef.current) {
            sceneRef.current.remove(tempStartSphereRef.current);
            tempStartSphereRef.current = null;
          }
          measureStartPointRef.current = null;
        }
        return;
      }

      // Case C: Markup Tool is Active (Create a Pin)
      if (activeToolRef.current === 'markup') {
        const point = hit.point;
        const title = newMarkupTitleRef.current.trim() || `현장 마크업 #${markupsRef.current.length + 1}`;
        
        const newMu = {
          id: Date.now(),
          title: title,
          type: 'defect',
          desc: newMarkupDescRef.current,
          pos: { x: point.x, y: point.y, z: point.z },
          cameraPos: { x: cameraRef.current.position.x, y: cameraRef.current.position.y, z: cameraRef.current.position.z }
        };

        // Update state
        setMarkups(prev => [...prev, newMu]);
        setNewMarkupTitle('');
        setSelectedObject({
          name: newMu.title,
          isMarkup: true,
          type: 'defect',
          desc: newMu.desc,
          pos: `X: ${point.x.toFixed(2)}, Y: ${point.y.toFixed(2)}, Z: ${point.z.toFixed(2)}`
        });

        // Add professional pulsing pin to three.js scene immediately
        const pinGroup = new THREE.Group();
        pinGroup.position.copy(point);
        pinGroup.isMarkupPin = true;
        pinGroup.markupId = newMu.id;

        const pinGeo = new THREE.SphereGeometry(0.3, 16, 16);
        const pinMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.95 });
        const pinMesh = new THREE.Mesh(pinGeo, pinMat);
        pinGroup.add(pinMesh);
        
        const coreGeo = new THREE.SphereGeometry(0.12, 8, 8);
        const core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
        pinMesh.add(core);

        const outerGeo = new THREE.RingGeometry(0.42, 0.48, 16);
        const outerRing = new THREE.Mesh(outerGeo, new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
        outerRing.rotation.x = Math.PI / 2;
        pinGroup.add(outerRing);

        sceneRef.current.add(pinGroup);
        
        // Reset active tool back to select
        setActiveTool('select');
        return;
      }

      // Case D: Select Object Tool is Active
      if (activeToolRef.current === 'select') {
        const clickedMesh = hit.object;
        
        // Skip selection for helper grid or markup pins
        if (clickedMesh.name === 'GridHelper' || clickedMesh.isMarkupPin || (clickedMesh.parent && clickedMesh.parent.isMarkupPin)) return;

        // Restore last selected object material
        if (lastSelectedMeshRef.current && lastSelectedMaterialRef.current) {
          lastSelectedMeshRef.current.material = lastSelectedMaterialRef.current;
        }

        // Keep track of clicked mesh and clone its material
        lastSelectedMeshRef.current = clickedMesh;
        lastSelectedMaterialRef.current = clickedMesh.material;

        // Apply visual cyan selection overlay
        const selectMat = clickedMesh.material.clone();
        selectMat.emissive = new THREE.Color(0x00f2fe);
        selectMat.emissiveIntensity = 0.45;
        clickedMesh.material = selectMat;

        // Display properties
        setSelectedObject({
          name: clickedMesh.name || '미분류 구조 부재',
          category: clickedMesh.userData.category || '기타',
          spec: clickedMesh.userData.spec || '현장 실측 필요',
          material: clickedMesh.userData.material || '구조재',
          length: clickedMesh.userData.length,
          area: clickedMesh.userData.area,
          system: clickedMesh.userData.system,
          uValue: clickedMesh.userData.uValue,
          concrete: clickedMesh.userData.concrete,
          volume: clickedMesh.userData.volume,
          pos: `X: ${hit.point.x.toFixed(2)}, Y: ${hit.point.y.toFixed(2)}, Z: ${hit.point.z.toFixed(2)}`
        });
      }
    } else {
      if (activeToolRef.current === 'select') {
        deselectAll();
      }
    }
  };

  const deselectAll = () => {
    if (lastSelectedMeshRef.current && lastSelectedMaterialRef.current) {
      lastSelectedMeshRef.current.material = lastSelectedMaterialRef.current;
    }
    lastSelectedMeshRef.current = null;
    lastSelectedMaterialRef.current = null;
    setSelectedObject(null);
  };

  // Camera focus helper with smooth lerping
  const focusCamera = (targetPos, camPos) => {
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!controls || !camera) return;

    const duration = 1200;
    const startCam = camera.position.clone();
    const startTarget = controls.target.clone();
    const endTarget = new THREE.Vector3(targetPos.x, targetPos.y, targetPos.z);
    const endCam = new THREE.Vector3(camPos.x, camPos.y, camPos.z);
    
    const startTime = performance.now();

    const anim = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3); // Cubic Out Easing

      camera.position.lerpVectors(startCam, endCam, ease);
      controls.target.lerpVectors(startTarget, endTarget, ease);
      
      if (progress < 1) {
        requestAnimationFrame(anim);
      }
    };
    requestAnimationFrame(anim);
  };

  const toggleLayer = (layerKey) => {
    setLayersVisibility(prev => ({
      ...prev,
      [layerKey]: !prev[layerKey]
    }));
  };

  const isolateLayer = (category) => {
    const isAlreadyIsolated = layersVisibility[category] && 
      Object.keys(layersVisibility).every(key => key === category || !layersVisibility[key]);

    if (isAlreadyIsolated) {
      setLayersVisibility({
        terrain: true,
        structure: true,
        mep: true,
        facade: true
      });
    } else {
      setLayersVisibility({
        terrain: category === 'terrain',
        structure: category === 'structure',
        mep: category === 'mep',
        facade: category === 'facade'
      });
    }
  };


  const clearMeasurements = () => {
    setMeasurements([]);
    const scene = sceneRef.current;
    if (scene) {
      const lines = scene.children.filter(c => c.isLine || (c.geometry && c.geometry.type === 'BufferGeometry' && c.material && c.material.color && c.material.color.getHex() === 0x00f2fe));
      lines.forEach(l => scene.remove(l));
    }
  };

  const toggleCameraMode = () => {
    const mode = cameraMode === 'perspective' ? 'orthographic' : 'perspective';
    setCameraMode(mode);

    const scene = sceneRef.current;
    const controls = controlsRef.current;
    const mount = mountRef.current;
    if (!scene || !controls || !mount) return;

    const width = mount.clientWidth;
    const height = mount.clientHeight;
    const aspect = width / height;
    const oldCam = cameraRef.current;

    let newCamera;
    if (mode === 'orthographic') {
      const d = oldCam.position.distanceTo(controls.target) * 0.45;
      newCamera = new THREE.OrthographicCamera(
        -d * aspect, d * aspect, d, -d, 0.1, 1000
      );
    } else {
      newCamera = new THREE.PerspectiveCamera(42, aspect, 0.1, 1000);
    }

    newCamera.position.copy(oldCam.position);
    newCamera.rotation.copy(oldCam.rotation);
    
    controls.object = newCamera;
    cameraRef.current = newCamera;
    controls.update();
  };

  const handleViewportPreset = (preset) => {
    if (!controlsRef.current || !cameraRef.current) return;
    
    let target, cam;
    switch (preset) {
      case 'ISO':
        target = { x: 0, y: 1, z: 0 };
        cam = { x: 24, y: 18, z: 30 };
        break;
      case 'TOP':
        target = { x: 0, y: 1, z: 0 };
        cam = { x: 0.01, y: 38, z: 0 }; // slight offset to avoid Gimbal lock
        break;
      case 'FRONT':
        target = { x: 0, y: 1, z: 0 };
        cam = { x: 0, y: 1, z: 38 };
        break;
      case 'RIGHT':
        target = { x: 0, y: 1, z: 0 };
        cam = { x: 38, y: 1, z: 0 };
        break;
      case 'BOTTOM':
        target = { x: 0, y: 1, z: 0 };
        cam = { x: 0.01, y: -38, z: 0 };
        break;
      case 'BACK':
        target = { x: 0, y: 1, z: 0 };
        cam = { x: 0, y: 1, z: -38 };
        break;
      case 'LEFT':
        target = { x: 0, y: 1, z: 0 };
        cam = { x: -38, y: 1, z: 0 };
        break;
      default:
        return;
    }
    focusCamera(target, cam);
  };

  // Search state inside left panel
  const [treeSearch, setTreeSearch] = useState('');

  // Filter bimTreeData based on search query
  const filteredBimTreeData = bimTreeData.map(group => {
    const filteredMembers = group.members.filter(member => 
      member.toLowerCase().includes(treeSearch.toLowerCase())
    );
    return { ...group, members: filteredMembers };
  }).filter(group => group.members.length > 0 || group.name.toLowerCase().includes(treeSearch.toLowerCase()));

  return (
    <div className="w-full h-full relative overflow-hidden select-none bg-[#06090F]">
      
      {/* ======================================================================
          🏗️ 3D CANVAS (전체 화면을 꽉 채우는 완전 일체형 3D 작업 데스크)
          ====================================================================== */}
      <div 
        ref={mountRef} 
        className="absolute inset-0 w-full h-full cursor-crosshair scanline-effect z-0" 
      />

      {/* ======================================================================
          🎯 CAD-STYLE HUD OVERLAY (정중앙 십자선 및 뷰포트 정보 수치)
          ====================================================================== */}
      <div className="absolute inset-0 pointer-events-none z-1 flex items-center justify-center">
        {/* Subtle engineering grid crosshair */}
        <div className="relative w-16 h-16 flex items-center justify-center opacity-40">
          <div className="absolute w-full h-[1px] bg-cyan-500/50" />
          <div className="absolute h-full w-[1px] bg-cyan-500/50" />
          <div className="absolute w-3 h-3 border border-cyan-400 rounded-full" />
          <div className="absolute text-[8px] font-mono text-cyan-400 -bottom-5">HUD LOCK</div>
        </div>

        {/* 📟 ADVANCED CAD HUD ENGINE BAR - Top Center */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-slate-950/90 border border-white/10 rounded-xl px-4 py-2 shadow-2xl backdrop-blur-xl z-10 pointer-events-auto">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
            <span className="text-[10px] font-black text-white tracking-widest uppercase">WebGL 2.0 CAD ENGINE</span>
          </div>
          <div className="h-3.5 w-[1px] bg-white/10" />
          <div className="flex items-center gap-3 font-mono text-[9px] text-slate-400 font-bold">
            <span className="text-cyan-400">EPSG:5186 (중부원점)</span>
            <span className="text-slate-600">•</span>
            <span>MODEL: STATION_3D_SUPER_REV6 (142.5 MB)</span>
            <span className="text-slate-600">•</span>
            <span className="text-emerald-400">WebGL 60 FPS</span>
          </div>
        </div>
      </div>

      {/* ======================================================================
          📟 FLOATING OVERLAY: LEFT PANEL (BIM 공종 구조 트리)
          - top-[88px] spacing is perfectly consistent.
          ====================================================================== */}
      <div className={`absolute top-[88px] bottom-4 left-4 w-80 glass-panel border border-white/5 rounded-xl p-4 flex flex-col z-10 transition-all duration-300 ${
        leftPanelOpen ? 'translate-x-0 opacity-100' : '-translate-x-[340px] opacity-0 pointer-events-none'
      }`}>
        {/* Panel Header */}
        <div className="flex items-center justify-between mb-4 pb-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <Layers3 className="text-cyan-400 w-4 h-4 animate-pulse" />
            <h2 className="text-xs font-black text-white tracking-wider uppercase">BIM 공종 구조 트리</h2>
          </div>
          <button 
            onClick={() => setLeftPanelOpen(false)}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Professional Search Filter Input */}
        <div className="mb-4 shrink-0">
          <div className="relative">
            <input 
              type="text" 
              placeholder="부재 이름 또는 ID 검색..." 
              value={treeSearch}
              onChange={(e) => setTreeSearch(e.target.value)}
              className="w-full bg-slate-950/60 border border-white/5 rounded-lg py-2 px-3 pr-8 text-[10.5px] text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/50 font-medium transition-all"
            />
            {treeSearch && (
              <button 
                onClick={() => setTreeSearch('')} 
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white text-[10px]"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Tree Elements Folders */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-0">
          {filteredBimTreeData.length === 0 ? (
            <div className="text-center py-10 text-slate-500 italic text-[10.5px]">검색 결과와 일치하는 부재가 없습니다.</div>
          ) : (
            filteredBimTreeData.map((item) => (
              <div key={item.id} className="border border-white/5 rounded-lg p-3 bg-slate-950/40">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] font-bold text-slate-200 flex items-center gap-2">
                    <span className={`w-1.5 h-1.5 rounded-full ${item.color}`} />
                    {item.name}
                  </span>
                  
                  <div className="flex items-center gap-2">
                    {/* Isolate Button */}
                    <button 
                      onClick={() => isolateLayer(item.category)}
                      className={`px-2 py-0.5 rounded text-[8.5px] font-extrabold transition-all cursor-pointer border ${
                        layersVisibility[item.category] && Object.keys(layersVisibility).every(key => key === item.category || !layersVisibility[key])
                          ? 'bg-amber-950/50 text-amber-400 border-amber-800/40 shadow-md'
                          : 'bg-slate-900/40 text-slate-400 border-white/5 hover:text-white hover:bg-slate-900'
                      }`}
                      title="단독 공종 격리 필터 (Isolate)"
                    >
                      ISO
                    </button>

                    {/* Visibility Toggle Button */}
                    <button 
                      onClick={() => toggleLayer(item.category)}
                      className={`p-1 rounded hover:bg-slate-900 text-slate-400 transition-colors cursor-pointer ${
                        layersVisibility[item.category] ? 'text-cyan-400 bg-cyan-950/10' : 'text-slate-600'
                      }`}
                      title="공종 가시성 토글"
                    >
                      {layersVisibility[item.category] ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Members Tree Node List */}
                <div className="pl-3 space-y-2 border-l border-white/5">
                  {item.members.map((member, i) => (
                    <div 
                      key={i} 
                      className="text-[10px] text-slate-400 py-0.5 hover:text-cyan-300 transition-colors cursor-pointer flex items-center gap-2 font-medium line-clamp-1"
                      onClick={() => {
                        if (!layersVisibility[item.category]) return;
                        const scene = sceneRef.current;
                        const mesh = scene.getObjectByName(member);
                        if (mesh) {
                          focusCamera(mesh.position, { x: mesh.position.x + 8, y: mesh.position.y + 6, z: mesh.position.z + 8 });
                          
                          // Select object simulation
                          if (lastSelectedMeshRef.current && lastSelectedMaterialRef.current) {
                            lastSelectedMeshRef.current.material = lastSelectedMaterialRef.current;
                          }
                          lastSelectedMeshRef.current = mesh;
                          lastSelectedMaterialRef.current = mesh.material;

                          const selectMat = mesh.material.clone();
                          selectMat.emissive = new THREE.Color(0x00f2fe);
                          selectMat.emissiveIntensity = 0.45;
                          mesh.material = selectMat;

                          setSelectedObject({
                            name: mesh.name,
                            category: mesh.userData.category || '기타',
                            spec: mesh.userData.spec || '현장 실측 규격',
                            material: mesh.userData.material || '구조재',
                            length: mesh.userData.length,
                            area: mesh.userData.area,
                            system: mesh.userData.system,
                            uValue: mesh.userData.uValue,
                            concrete: mesh.userData.concrete,
                            volume: mesh.userData.volume,
                            pos: `X: ${mesh.position.x.toFixed(2)}, Y: ${mesh.position.y.toFixed(2)}, Z: ${mesh.position.z.toFixed(2)}`
                          });
                        }
                      }}
                    >
                      <span className="w-1.5 h-1.5 bg-slate-600 rounded-full shrink-0" />
                      <span className="truncate">{member}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Integrated Guide (showHelp) inside Left Panel */}
        {showHelp && (
          <div className="mt-4 p-3 border border-cyan-500/10 bg-cyan-950/5 rounded-xl shrink-0 relative">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[10px] font-bold text-cyan-400 flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5 animate-pulse" /> 현장 BIM 포탈 퀵 가이드
              </h3>
              <button 
                onClick={() => setShowHelp(false)}
                className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="가이드 숨기기"
              >
                ✕
              </button>
            </div>
            <p className="text-[9.5px] text-slate-400 leading-relaxed font-medium">
              마우스 좌클릭으로 부재를 선택하고, 우클릭 드래그로 화면을 회전할 수 있습니다. 하단 도구를 활용하여 단면 분할, 치수 실측 및 하자 마킹 등의 전문 CAD 기능을 검증하세요.
            </p>
          </div>
        )}
      </div>

      {/* LEFT PANEL TOGGLE TRIGGER BUTTON */}
      {!leftPanelOpen && (
        <button 
          onClick={() => setLeftPanelOpen(true)}
          className="absolute top-[88px] left-4 p-3 rounded-lg bg-slate-950/90 hover:bg-slate-900 border border-white/10 text-cyan-400 hover:text-white transition-all shadow-2xl z-10 cursor-pointer"
          title="공종 트리 열기"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* ======================================================================
          📟 FLOATING OVERLAY: RIGHT PANEL (부재 스펙 속성 정보창)
          - top-[88px] spacing is perfectly consistent.
          ====================================================================== */}
      <div className={`absolute top-[88px] bottom-4 right-4 w-80 glass-panel border border-white/5 rounded-xl p-4 flex flex-col z-10 transition-all duration-300 ${
        rightPanelOpen ? 'translate-x-0 opacity-100' : 'translate-x-[340px] opacity-0 pointer-events-none'
      }`}>
        {/* Panel Header */}
        <div className="flex items-center justify-between mb-4 pb-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="text-cyan-400 w-4 h-4 animate-pulse" />
            <h2 className="text-xs font-black text-white tracking-wider uppercase">BIM 속성 검사기 (Properties)</h2>
          </div>
          <button 
            onClick={() => setRightPanelOpen(false)}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Spec Content */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1 min-h-0">
          
          {/* Object Spec Details */}
          <div className="p-3 border border-white/5 rounded-xl bg-slate-950/40">
            <div className="text-[10px] text-slate-400 uppercase font-black tracking-wider mb-3 flex items-center gap-1">
              <Database className="w-3.5 h-3.5 text-cyan-400" /> 실시간 속성 분석
            </div>
            
            {selectedObject ? (
              <div className="space-y-3 text-[10.5px]">
                <div>
                  <div className="text-[8.5px] text-slate-500 font-bold">부재 고유 ID 및 명칭</div>
                  <div className="text-cyan-300 font-bold text-xs mt-0.5">{selectedObject.name}</div>
                </div>

                {selectedObject.isMarkup ? (
                  <div className="p-3 bg-red-950/30 border border-red-900/40 rounded-lg space-y-2">
                    <div className="text-[9.5px] text-red-400 font-extrabold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 animate-bounce" /> 등록된 현장 하자 이슈
                    </div>
                    <div className="text-slate-300 leading-relaxed font-medium">{selectedObject.desc}</div>
                    <div className="text-[8.5px] text-slate-500 font-mono mt-2 pt-2 border-t border-red-900/20">{selectedObject.pos}</div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    
                    {/* Collapsible Section 1: Identity Data */}
                    <div className="border border-white/5 rounded-lg overflow-hidden bg-slate-900/40">
                      <button
                        onClick={() => setCollapsedProps(prev => ({ ...prev, identity: !prev.identity }))}
                        className="w-full flex items-center justify-between px-3 py-2 text-[9px] font-black text-slate-300 bg-slate-950/40 hover:bg-slate-950/85 border-b border-white/5 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="text-cyan-500 font-mono text-[10px]">📂</span> 고유 식별 정보 (Identity)
                        </span>
                        <span className="text-[8px] text-slate-500 font-bold">{collapsedProps.identity ? 'EXPAND' : 'COLLAPSE'}</span>
                      </button>
                      {!collapsedProps.identity && (
                        <div className="p-3 space-y-2 text-[10px]">
                          <div className="flex justify-between border-b border-white/5 pb-1">
                            <span className="text-slate-500 font-bold">부재 분류 코드</span>
                            <span className="text-slate-200 font-mono font-medium">BIM-{selectedObject.category === 'terrain' ? 'CVL' : selectedObject.category === 'mep' ? 'MEP' : selectedObject.category === 'facade' ? 'FCD' : 'STR'}-{Math.abs(selectedObject.name.charCodeAt(0) || 42)}</span>
                          </div>
                          <div className="flex justify-between border-b border-white/5 pb-1">
                            <span className="text-slate-500 font-bold">공종 카테고리</span>
                            <span className="text-cyan-400 font-semibold">{selectedObject.category === 'terrain' ? '토목/지반' : selectedObject.category === 'mep' ? '설비/MEP' : selectedObject.category === 'facade' ? '외벽/Facade' : '구조/Structure'}</span>
                          </div>
                          <div className="flex justify-between pb-0.5">
                            <span className="text-slate-500 font-bold">설계 단계 (Phase)</span>
                            <span className="text-slate-300 font-medium">공사용 실시설계 (IFC)</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Collapsible Section 2: Dimensions */}
                    <div className="border border-white/5 rounded-lg overflow-hidden bg-slate-900/40">
                      <button
                        onClick={() => setCollapsedProps(prev => ({ ...prev, dimensions: !prev.dimensions }))}
                        className="w-full flex items-center justify-between px-3 py-2 text-[9px] font-black text-slate-300 bg-slate-950/40 hover:bg-slate-950/85 border-b border-white/5 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="text-cyan-500 font-mono text-[10px]">📂</span> 물량 및 치수 (Dimensions)
                        </span>
                        <span className="text-[8px] text-slate-500 font-bold">{collapsedProps.dimensions ? 'EXPAND' : 'COLLAPSE'}</span>
                      </button>
                      {!collapsedProps.dimensions && (
                        <div className="p-3 space-y-2 text-[10px]">
                          <div className="flex justify-between border-b border-white/5 pb-1">
                            <span className="text-slate-500 font-bold">규격 사양</span>
                            <span className="text-slate-200 font-medium truncate max-w-[140px]" title={selectedObject.spec}>{selectedObject.spec}</span>
                          </div>
                          {selectedObject.length && (
                            <div className="flex justify-between border-b border-white/5 pb-1">
                              <span className="text-slate-500 font-bold">부재 설계 길이</span>
                              <span className="text-slate-200 font-mono font-medium">{selectedObject.length}</span>
                            </div>
                          )}
                          {selectedObject.volume && (
                            <div className="flex justify-between border-b border-white/5 pb-1">
                              <span className="text-slate-500 font-bold">산출 체적 Volume</span>
                              <span className="text-slate-200 font-mono font-medium">{selectedObject.volume}</span>
                            </div>
                          )}
                          {selectedObject.area && (
                            <div className="flex justify-between border-b border-white/5 pb-1">
                              <span className="text-slate-500 font-bold">투영 면적 Area</span>
                              <span className="text-slate-200 font-mono font-medium">{selectedObject.area}</span>
                            </div>
                          )}
                          {selectedObject.system && (
                            <div className="flex flex-col gap-0.5 pb-0.5">
                              <span className="text-slate-500 font-bold">소속 설비 계통</span>
                              <span className="text-slate-300 font-medium text-[9.5px] truncate" title={selectedObject.system}>{selectedObject.system}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Collapsible Section 3: Structural Details */}
                    {(selectedObject.material || selectedObject.concrete || selectedObject.uValue) && (
                      <div className="border border-white/5 rounded-lg overflow-hidden bg-slate-900/40">
                        <button
                          onClick={() => setCollapsedProps(prev => ({ ...prev, structural: !prev.structural }))}
                          className="w-full flex items-center justify-between px-3 py-2 text-[9px] font-black text-slate-300 bg-slate-950/40 hover:bg-slate-950/85 border-b border-white/5 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="text-cyan-500 font-mono text-[10px]">📂</span> 구조 성능 사양 (Structural)
                          </span>
                          <span className="text-[8px] text-slate-500 font-bold">{collapsedProps.structural ? 'EXPAND' : 'COLLAPSE'}</span>
                        </button>
                        {!collapsedProps.structural && (
                          <div className="p-3 space-y-2 text-[10px]">
                            {selectedObject.material && (
                              <div className="flex justify-between border-b border-white/5 pb-1">
                                <span className="text-slate-500 font-bold">주요 설계 재질</span>
                                <span className="text-slate-200 font-medium">{selectedObject.material}</span>
                              </div>
                            )}
                            {selectedObject.concrete && (
                              <div className="flex justify-between border-b border-white/5 pb-1">
                                <span className="text-slate-500 font-bold">콘크리트 강도</span>
                                <span className="text-slate-200 font-semibold text-emerald-400">{selectedObject.concrete}</span>
                              </div>
                            )}
                            {selectedObject.uValue && (
                              <div className="flex justify-between pb-0.5">
                                <span className="text-slate-500 font-bold">설계 열관류율</span>
                                <span className="text-slate-200 font-mono">{selectedObject.uValue}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Collapsible Section 4: Georeferencing */}
                    <div className="border border-white/5 rounded-lg overflow-hidden bg-slate-900/40">
                      <button
                        onClick={() => setCollapsedProps(prev => ({ ...prev, georef: !prev.georef }))}
                        className="w-full flex items-center justify-between px-3 py-2 text-[9px] font-black text-slate-300 bg-slate-950/40 hover:bg-slate-950/85 border-b border-white/5 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="text-cyan-500 font-mono text-[10px]">📂</span> 지리정밀 측치계 (Georef)
                        </span>
                        <span className="text-[8px] text-slate-500 font-bold">{collapsedProps.georef ? 'EXPAND' : 'COLLAPSE'}</span>
                      </button>
                      {!collapsedProps.georef && (
                        <div className="p-3 space-y-2 text-[10px]">
                          <div className="flex flex-col gap-1 border-b border-white/5 pb-1.5">
                            <span className="text-slate-500 font-bold">정밀 측위 3D 중심 좌표</span>
                            <span className="text-cyan-400 font-mono text-[9.5px] bg-slate-950/60 px-1.5 py-1 rounded border border-white/5 truncate">{selectedObject.pos}</span>
                          </div>
                          <div className="flex justify-between border-b border-white/5 pb-1">
                            <span className="text-slate-500 font-bold">지도 도엽 투영계</span>
                            <span className="text-slate-300 font-mono">EPSG:5186 (중부원점)</span>
                          </div>
                          <div className="flex justify-between pb-0.5">
                            <span className="text-slate-500 font-bold">수직 준조 타원체</span>
                            <span className="text-slate-300 font-mono font-medium">WGS84 Ellipsoid</span>
                          </div>
                        </div>
                      )}
                    </div>

                  </div>
                )}
              </div>
            ) : (
              <div className="py-10 text-center text-slate-500 italic text-[10.5px]">
                3D 부재를 클릭하면 설계 속성 데이터를 실시간 파싱합니다.
              </div>
            )}
          </div>

          {/* 3D Markup Issue Tracker List */}
          <div className="border-t border-white/5 pt-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <MapPin className="text-red-400 w-4 h-4" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">하자 이슈 트래커</span>
              </div>
              <span className="bg-red-950/80 text-red-400 border border-red-900/50 rounded px-1.5 py-0.5 text-[8.5px] font-mono font-bold">
                {markups.length}건 접수
              </span>
            </div>

            <div className="space-y-2">
              {markups.map((mu) => (
                <div 
                  key={mu.id} 
                  onClick={() => {
                    setSelectedObject({
                      name: mu.title,
                      isMarkup: true,
                      type: mu.type,
                      desc: mu.desc,
                      pos: `X: ${mu.pos.x.toFixed(2)}, Y: ${mu.pos.y.toFixed(2)}, Z: ${mu.pos.z.toFixed(2)}`
                    });
                    focusCamera(mu.pos, mu.cameraPos);
                  }}
                  className="p-3 border border-white/5 rounded-xl bg-slate-950/40 hover:bg-slate-900/60 hover:border-red-500/30 transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[8px] px-1.5 py-0.5 rounded font-bold uppercase ${
                      mu.type === 'defect' ? 'bg-red-950/50 text-red-400 border border-red-900/30' : 'bg-amber-950/50 text-amber-400 border border-amber-900/30'
                    }`}>
                      {mu.type === 'defect' ? '시공 결함' : '설계 간섭'}
                    </span>
                    <span className="text-[8px] text-slate-500 font-mono">Camera Sync</span>
                  </div>
                  <div className="text-[10.5px] font-bold text-slate-200 group-hover:text-cyan-400 transition-colors line-clamp-1">{mu.title}</div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* RIGHT PANEL TOGGLE TRIGGER BUTTON - Aligned exactly at top-[88px] */}
      {!rightPanelOpen && (
        <button 
          onClick={() => setRightPanelOpen(true)}
          className="absolute top-[88px] right-4 p-3 rounded-lg bg-slate-950/90 hover:bg-slate-900 border border-white/10 text-cyan-400 hover:text-white transition-all shadow-2xl z-10 cursor-pointer"
          title="검사 정보 열기"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      {/* ======================================================================
          📟 FLOATING OVERLAY: TOOL SPECIFIC FLOATING WIDGET (하단 중앙 서브 제어 패널)
          - Adjusted to bottom-[76px] to create a perfect 16px gap above the bottom-4 toolbar.
          ====================================================================== */}
      {activeTool === 'clip' && (
        <div className="absolute bottom-[76px] left-1/2 -translate-x-1/2 w-96 glass-panel p-4 z-10 border border-cyan-500/30 shadow-2xl rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest flex items-center gap-1">
              <Scissors className="w-3.5 h-3.5" /> 3D 단면 분할 (실시간 절단 슬라이서)
            </span>
            <span className="text-xs text-slate-200 font-mono font-bold">{clippingValue} m</span>
          </div>

          {/* 3-Axis selector buttons */}
          <div className="flex bg-slate-950/80 border border-white/5 rounded-lg p-0.5 mb-3 gap-1">
            {['X', 'Y', 'Z'].map(axis => (
              <button
                key={axis}
                onClick={() => setClippingAxis(axis)}
                className={`flex-1 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                  clippingAxis === axis 
                    ? 'bg-cyan-500 text-slate-950 shadow-md font-black' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-900/40'
                }`}
              >
                {axis}축 단면
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4">
            <input 
              type="range" 
              min="-15" 
              max="15" 
              step="0.5"
              value={clippingValue} 
              onChange={(e) => setClippingValue(parseFloat(e.target.value))}
              className="flex-1 accent-cyan-400 bg-slate-900 rounded-lg h-1 cursor-pointer"
            />
            <button 
              onClick={() => setClippingValue(0)}
              className="text-[10px] text-slate-300 hover:text-white border border-white/5 bg-slate-950 px-2.5 py-1 rounded cursor-pointer transition-colors"
            >
              초기화
            </button>
          </div>
        </div>
      )}

      {activeTool === 'measure' && (
        <div className="absolute bottom-[76px] left-1/2 -translate-x-1/2 w-96 glass-panel p-4 z-10 border border-cyan-500/30 shadow-2xl rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5 animate-pulse" /> 3D 실측 거리 측정 기록
            </span>
            <button 
              onClick={clearMeasurements}
              className="text-[9px] text-red-400 hover:text-red-300 hover:bg-red-950/40 border border-red-950/60 bg-slate-950 px-2 py-1 rounded transition-colors cursor-pointer"
            >
              기록 삭제
            </button>
          </div>
          <p className="text-[10.5px] text-slate-300 leading-relaxed mb-3">
            BIM 구조물의 표면 중 측정하고 싶은 **두 곳을 차례로 마우스 클릭**해 주세요.
          </p>
          
          <div className="max-h-24 overflow-y-auto space-y-1.5 pr-1 font-mono text-[10px]">
            {measurements.length === 0 ? (
              <div className="text-slate-500 text-center py-2.5 italic text-[10px]">등록된 측정 기록이 없습니다.</div>
            ) : (
              measurements.map((m, idx) => {
                // Calculate delta X, delta Y, delta Z to show professional CAD detail
                const dx = Math.abs(m.end.x - m.start.x) * 2.5;
                const dy = Math.abs(m.end.y - m.start.y) * 2.5;
                const dz = Math.abs(m.end.z - m.start.z) * 2.5;
                return (
                  <div key={m.id} className="p-2 border border-white/5 bg-slate-950/60 rounded flex flex-col gap-1">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400 font-bold">측정 #{idx+1}</span>
                      <span className="text-cyan-400 font-black">{m.value}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-[8.5px] text-slate-500 text-center border-t border-white/5 pt-1">
                      <div>ΔX: {dx.toFixed(2)}m</div>
                      <div>ΔY: {dy.toFixed(2)}m</div>
                      <div>ΔZ: {dz.toFixed(2)}m</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeTool === 'markup' && (
        <div className="absolute bottom-[76px] left-1/2 -translate-x-1/2 w-96 glass-panel p-4 z-10 border border-cyan-500/30 shadow-2xl rounded-xl">
          <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest flex items-center gap-1.5 mb-2">
            <MapPin className="w-3.5 h-3.5 text-red-400" /> 3D 지오 하저 마킹 등록
          </span>
          <p className="text-[10.5px] text-slate-300 leading-relaxed mb-3">
            하자 요약 입력 후, **BIM 구조물 표면에 클릭하면 해당 3D 위치에 마커가 등록**됩니다.
          </p>
          <div className="space-y-2">
            <input 
              type="text" 
              placeholder="이슈 요약 (예: 기둥 크랙 발견)" 
              value={newMarkupTitle}
              onChange={(e) => setNewMarkupTitle(e.target.value)}
              className="w-full bg-slate-900 border border-white/5 text-xs text-white rounded p-2 focus:outline-none focus:border-cyan-400 font-medium"
            />
            <textarea 
              placeholder="상세 하자 지시 내용 작성..." 
              value={newMarkupDesc}
              onChange={(e) => setNewMarkupDesc(e.target.value)}
              rows={2}
              className="w-full bg-slate-900 border border-white/5 text-xs text-white rounded p-2 focus:outline-none focus:border-cyan-400 resize-none font-medium"
            />
          </div>
        </div>
      )}

      {activeTool === 'explode' && (
        <div className="absolute bottom-[76px] left-1/2 -translate-x-1/2 w-96 glass-panel p-4 z-10 border border-cyan-500/30 shadow-2xl rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-widest flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-400 animate-pulse" /> 3D 부재 입체 분해 (Exploded View)
            </span>
            <span className="text-xs text-slate-200 font-mono font-bold">{explodeValue}%</span>
          </div>
          <p className="text-[10.5px] text-slate-300 leading-relaxed mb-3 font-medium">
            슬라이더를 조정하여 **건물 각 레이어(지붕, 슬래브, 외벽, 설비)를 공중 분해**하여 정밀 내부 단면을 검사하세요.
          </p>
          <div className="flex items-center gap-4">
            <input 
              type="range" 
              min="0" 
              max="100" 
              step="1"
              value={explodeValue} 
              onChange={(e) => setExplodeValue(parseInt(e.target.value))}
              className="flex-1 accent-cyan-400 bg-slate-900 rounded-lg h-1 cursor-pointer"
            />
            <button 
              onClick={() => setExplodeValue(0)}
              className="text-[10px] text-slate-300 hover:text-white border border-white/5 bg-slate-950 px-2.5 py-1 rounded cursor-pointer transition-colors"
            >
              초기화
            </button>
          </div>
        </div>
      )}

      {/* ======================================================================
          📟 FLOATING OVERLAY: BOTTOM CENTER MAIN TOOLBAR (전문가용 3D 통합 조작 툴바)
          - Centered globally at bottom-4 to align perfectly with left/right panels.
          ====================================================================== */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center">
        <div className="flex bg-slate-950/95 border border-white/10 rounded-xl p-1 shadow-2xl items-center gap-1 backdrop-blur-xl h-11">
          
          {/* 1) Select Tool */}
          <button
            onClick={() => setActiveTool('select')}
            className={`h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
              activeTool === 'select' 
                ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20 font-black' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/60'
            }`}
          >
            <MousePointer className="w-3.5 h-3.5" />
            <span>부재 선택</span>
          </button>

          {/* 2) Clipping Tool */}
          <button
            onClick={() => {
              setActiveTool('clip');
              deselectAll();
            }}
            className={`h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
              activeTool === 'clip' 
                ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20 font-black' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/60'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>단면 분할</span>
          </button>

          {/* 3) Measure Tool */}
          <button
            onClick={() => {
              setActiveTool('measure');
              deselectAll();
            }}
            className={`h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
              activeTool === 'measure' 
                ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20 font-black' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/60'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>치수 측정</span>
          </button>

          {/* 4) Markup Tool */}
          <button
            onClick={() => {
              setActiveTool('markup');
              deselectAll();
            }}
            className={`h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
              activeTool === 'markup' 
                ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20 font-black' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/60'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>하자 마킹</span>
          </button>

          {/* 5) Explode Tool (부재 분해) */}
          <button
            onClick={() => {
              setActiveTool('explode');
              deselectAll();
            }}
            className={`h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
              activeTool === 'explode' 
                ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20 font-black' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/60'
            }`}
            title="3D 부재 입체 분해 검사"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>부재 분해</span>
          </button>

          {/* Clean Vertical Divider */}
          <div className="w-[1px] h-5 bg-white/10 mx-1.5 self-stretch" />

          {/* Home Reset Camera (Integrated) */}
          <button 
            onClick={() => {
              if (controlsRef.current && cameraRef.current) {
                focusCamera({ x: 0, y: 1, z: 0 }, { x: 24, y: 18, z: 30 });
              }
            }}
            className="h-9 w-9 flex items-center justify-center rounded-lg bg-slate-900/40 text-slate-400 hover:text-white hover:bg-slate-800/80 transition-all cursor-pointer"
            title="카메라 시점 원점 복원"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ======================================================================
          📟 FLOATING OVERLAY: COMPASS HUD & TECH STATS
          - Rotating compass and system performance statistics
          ====================================================================== */}
      <div className="absolute bottom-4 left-4 flex flex-col gap-2.5 z-10 pointer-events-none">
        {(!leftPanelOpen || !showHelp) && (
          <div className="flex items-center gap-3 bg-slate-950/80 border border-white/5 rounded-xl p-2.5 backdrop-blur-md shadow-2xl">
            {/* SVG Compass */}
            <div className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center bg-slate-900 relative">
              <div ref={compassRef} className="w-8 h-8 transition-transform duration-75 relative">
                {/* North arrow indicator */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[3px] border-l-transparent border-r-[3px] border-r-transparent border-b-[8px] border-b-red-500" />
                {/* South arrow indicator */}
                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[3px] border-l-transparent border-r-[3px] border-r-transparent border-t-[8px] border-t-slate-500" />
                <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[7px] font-black text-red-500 font-mono">N</span>
              </div>
              {/* Compass center point */}
              <div className="w-1.5 h-1.5 rounded-full bg-white absolute" />
            </div>
            <div className="flex flex-col">
              <span className="text-[9.5px] font-mono font-bold text-slate-300">BEARING: ARCHI-NORTH</span>
              <span className="flex items-center gap-1.5 text-[8.5px] font-mono font-bold text-emerald-400">
                <span className="w-1 h-1 rounded-full bg-emerald-400 animate-ping" />
                WebGL 60 FPS • RAW ACCEL
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ======================================================================
          🧭 CAD VIEWPORT PRESETS CONTROLLER (3D 각도 빠른 제어 스위처 & 3D ViewCube)
          - top-[88px] spacing is perfectly consistent.
          - slides horizontally in response to right panel visibility.
          ====================================================================== */}
      <div className={`absolute top-[88px] transition-all duration-300 z-10 flex flex-col items-center gap-2.5 bg-slate-950/90 border border-white/10 rounded-xl p-3 shadow-2xl backdrop-blur-md ${
        rightPanelOpen ? 'right-[352px]' : 'right-4'
      }`}>
        <div className="text-[8px] font-mono text-center text-slate-500 font-extrabold pb-1.5 border-b border-white/5 w-full select-none">NAVIGATOR</div>
        
        {/* Interactive 3D CSS ViewCube */}
        <div className="viewcube-wrapper relative cursor-grab active:cursor-grabbing">
          <div ref={viewCubeRef} className="viewcube">
            <div onClick={() => handleViewportPreset('TOP')} className="viewcube-face top">TOP</div>
            <div onClick={() => handleViewportPreset('BOTTOM')} className="viewcube-face bottom">BOT</div>
            <div onClick={() => handleViewportPreset('FRONT')} className="viewcube-face front">FRONT</div>
            <div onClick={() => handleViewportPreset('BACK')} className="viewcube-face back">BACK</div>
            <div onClick={() => handleViewportPreset('LEFT')} className="viewcube-face left">LEFT</div>
            <div onClick={() => handleViewportPreset('RIGHT')} className="viewcube-face right">RIGHT</div>
          </div>
        </div>

        <div className="h-[1px] bg-white/5 w-full" />
        
        {/* Presets and Camera mode */}
        <div className="flex flex-col gap-1 w-full">
          {['ISO', 'TOP', 'FRONT', 'RIGHT'].map(view => (
            <button
              key={view}
              onClick={() => handleViewportPreset(view)}
              className="w-11 h-7 rounded-lg flex items-center justify-center text-[9px] font-black tracking-wider border border-white/5 bg-slate-900/60 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/30 hover:bg-slate-950 transition-all cursor-pointer"
            >
              {view}
            </button>
          ))}
          
          <div className="h-[1px] bg-white/5 w-full my-0.5" />
          
          {/* Ortho / Perspective Toggle */}
          <button
            onClick={toggleCameraMode}
            className="w-11 h-7 rounded-lg flex items-center justify-center text-[8px] font-black border border-white/5 bg-slate-900/60 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30 hover:bg-slate-950 transition-all cursor-pointer"
            title={cameraMode === 'perspective' ? '원근 뷰 (Perspective)' : '평행 투영 뷰 (Orthographic)'}
          >
            {cameraMode === 'perspective' ? 'PERS' : 'ORTH'}
          </button>

          <div className="h-[1px] bg-white/5 w-full my-1.5" />
          <div className="text-[8px] font-mono text-center text-slate-500 font-extrabold pb-1 border-b border-white/5 w-full select-none">LEVELS</div>
          <div className="flex flex-col gap-1 w-full mt-1.5">
            {[
              { id: 'Roof', name: 'RF', elevation: '+9.5m' },
              { id: '2F', name: '2F', elevation: '+5.0m' },
              { id: '1F', name: '1F', elevation: '+1.2m' },
              { id: 'B1', name: 'B1', elevation: '-4.5m' },
              { id: 'All', name: 'ALL', elevation: '전체' }
            ].map(floor => (
              <button
                key={floor.id}
                onClick={() => setSelectedFloor(floor.id)}
                className={`w-11 h-8 rounded-lg flex flex-col items-center justify-center border transition-all cursor-pointer ${
                  selectedFloor === floor.id
                    ? 'bg-gradient-to-b from-cyan-500 to-blue-500 text-slate-950 border-cyan-400 font-black shadow-lg shadow-cyan-500/20'
                    : 'border-white/5 bg-slate-900/60 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30 hover:bg-slate-950'
                }`}
                title={`${floor.name} 레벨 필터 (${floor.elevation})`}
              >
                <span className="text-[9px] leading-tight">{floor.name}</span>
                <span className={`text-[6.5px] leading-none opacity-85 ${selectedFloor === floor.id ? 'text-slate-950' : 'text-slate-500'}`}>{floor.elevation}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ======================================================================
          🏷️ DYNAMIC 3D FLOATING LABELS & TAGS (HTML overlays synchronized with 3D coordinates)
          ====================================================================== */}
      <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
        {projectedLabels.map(l => {
          if (l.type === 'markup') {
            return (
              <div
                key={l.id}
                style={{ 
                  position: 'absolute', 
                  left: l.x, 
                  top: l.y, 
                  transform: 'translate(-50%, -100%) translateY(-12px)' 
                }}
                className="pointer-events-auto cursor-pointer group"
                onClick={() => {
                  setSelectedObject({
                    name: l.raw.title,
                    isMarkup: true,
                    type: l.raw.type,
                    desc: l.raw.desc,
                    pos: `X: ${l.raw.pos.x.toFixed(2)}, Y: ${l.raw.pos.y.toFixed(2)}, Z: ${l.raw.pos.z.toFixed(2)}`
                  });
                  focusCamera(l.raw.pos, l.raw.cameraPos);
                }}
              >
                {/* Glowing markup pin card */}
                <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg shadow-2xl border backdrop-blur-md transition-all duration-300 scale-90 group-hover:scale-100 ${
                  l.muType === 'defect' 
                    ? 'bg-red-950/95 text-red-200 border-red-500/40 group-hover:border-red-400' 
                    : 'bg-amber-950/95 text-amber-200 border-amber-500/40 group-hover:border-amber-400'
                }`}>
                  <span className="w-1.5 h-1.5 rounded-full animate-ping shrink-0 bg-current" />
                  <span className="text-[10px] font-extrabold whitespace-nowrap tracking-tight">
                    {l.muType === 'defect' ? '⚠️ 하자' : '⚡ 간섭'}: {l.title}
                  </span>
                </div>
                {/* Connector line down to the 3D sphere */}
                <div className={`w-[1px] h-3 mx-auto ${l.muType === 'defect' ? 'bg-red-500/50' : 'bg-amber-500/50'}`} />
              </div>
            );
          } else if (l.type === 'measure') {
            return (
              <div
                key={l.id}
                style={{ 
                  position: 'absolute', 
                  left: l.x, 
                  top: l.y, 
                  transform: 'translate(-50%, -50%)' 
                }}
                className="bg-slate-950/95 text-cyan-400 border border-cyan-500/40 px-2 py-0.5 rounded-full shadow-2xl text-[9px] font-black font-mono flex items-center gap-1 backdrop-blur-md select-none scale-90"
              >
                <Ruler className="w-2.5 h-2.5" />
                <span>#{l.index}: {l.title}</span>
              </div>
            );
          } else if (l.type === 'axis') {
            return (
              <div
                key={l.id}
                style={{ 
                  position: 'absolute', 
                  left: l.x, 
                  top: l.y, 
                  transform: 'translate(-50%, -50%)' 
                }}
                className="w-5 h-5 rounded-full border border-cyan-500/50 bg-slate-950/95 text-cyan-400 font-mono text-[9px] font-black flex items-center justify-center shadow-lg select-none backdrop-blur-md"
              >
                {l.title}
              </div>
            );
          }
          return null;
        })}
      </div>

    </div>
  );
}
