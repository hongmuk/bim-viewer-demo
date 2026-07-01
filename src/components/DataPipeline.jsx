import React, { useState, useEffect } from 'react';
import { 
  Cpu, 
  UploadCloud, 
  HardDrive, 
  Zap, 
  ArrowRight, 
  FileCode, 
  CheckCircle, 
  BarChart4, 
  Download, 
  RefreshCw,
  Terminal,
  Layers,
  Sparkles,
  ExternalLink
} from 'lucide-react';

export default function DataPipeline() {
  const [selectedPresetFile, setSelectedPresetFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStep, setCurrentStep] = useState(0); // 0 to 5
  const [processProgress, setProcessProgress] = useState(0);
  const [processStats, setProcessProgressStats] = useState(null);
  const [activeCodeTab, setActiveCodeTab] = useState('nodejs-ifc'); // 'nodejs-ifc', 'potree', 'python-blender'

  // Presets of heavy raw models
  const rawPresets = [
    { 
      id: 'bim-complex', 
      name: '현장_메인_오피스타워_상세설계.rvt', 
      type: 'Revit (BIM)', 
      rawSize: '685 MB', 
      reducedSize: '12.4 MB', 
      reduction: '98.2%', 
      elementsCount: '145,280 objects',
      surveyType: '설계 원본'
    },
    { 
      id: 'ifc-mep', 
      name: '기계설비_소방공조_상세배관.ifc', 
      type: 'IFC (Open BIM)', 
      rawSize: '342 MB', 
      reducedSize: '8.1 MB', 
      reduction: '97.6%', 
      elementsCount: '62,810 elements',
      surveyType: '설계 원본'
    },
    { 
      id: 'pointcloud-las', 
      name: '토목지형_광대역_3D_레이저측량.las', 
      type: 'Point Cloud (Lidar)', 
      rawSize: '1.82 GB', 
      reducedSize: '36.8 MB', 
      reduction: '98.0%', 
      elementsCount: '48,200,000 points',
      surveyType: '드론/Lidar 측량'
    }
  ];

  // Pipeline execution simulation steps
  const steps = [
    { label: '데이터 스키마 파싱 및 구조 메타데이터 분리', desc: 'RVT/IFC/LAS 물리 바이너리를 읽어 BIM 속성 트리 정보와 3D 기하 정보를 논리 계층으로 나눕니다.' },
    { label: '인스턴싱 및 메쉬 단순화 (Mesh Simplification)', desc: '배관 피팅, 기둥 등 중복되는 기하학적 형태를 단일 참조 메쉬로 합치고, 불필요한 고해상도 볼트를 로우폴리곤화합니다.' },
    { label: '공간 8진트리 분할 (Octree Indexing)', desc: '광대역 Point Cloud나 복잡한 건물을 공간별로 바둑판처럼 쪼개어, 사용자가 바라보는 화면 크기(LOD)에 맞는 영역만 가져오도록 정렬합니다.' },
    { label: 'Draco & Meshopt 바이너리 압축', desc: '웹 송수신 속도를 최적화하기 위해, 3D 정점 데이터(Vertices) 및 텍스처를 구글 Draco 및 Meshopt 고압축 바이너리로 디플레이트합니다.' },
    { label: '경량 웹 뷰어 포맷 (.glb / .xkt) 데이터 빌드', desc: '최종적으로 웹 브라우저가 수 밀리초 내에 파싱하여 하드웨어 가속으로 렌더링할 수 있는 규격 형태로 빌드를 마무리합니다.' }
  ];

  // Code templates for technical documentation
  const codeTemplates = {
    'nodejs-ifc': `/**
 * High-Performance IFC to Web-friendly GLB/glTF Converter
 * Powered by web-ifc and gltf-pipeline
 */
const fs = require('fs');
const WebIFC = require('web-ifc/web-ifc-api-node');
const { MeshoptEncoder } = require('meshoptimizer');
const { processGltf } = require('gltf-pipeline');

async function convertIFCToGlb(inputPath, outputPath) {
  console.log(\`[1/4] Loading IFC Raw File: \${inputPath}\`);
  const ifcAPI = new WebIFC.IfcAPI();
  await ifcAPI.Init();
  
  const fileData = fs.readFileSync(inputPath);
  const modelID = ifcAPI.OpenModel(fileData);
  
  console.log(\`[2/4] Parsing structural elements and compiling geometries...\`);
  // 인스턴스화 대상 부재 그룹 축출 (예: 볼트, 기둥, 배관 엘보우 등)
  const instances = extractRepeatedElements(ifcAPI, modelID);
  
  console.log(\`[3/4] Optimizing meshes using Meshopt Encoder and Simplifying...\`);
  const gltfRaw = buildGltfFromIfc(ifcAPI, modelID, instances);
  
  console.log(\`[4/4] Deflating to ultra-light GLB via Google Draco / Meshopt...\`);
  const options = {
    binary: true,
    dracoOptions: {
      compressionLevel: 10,
      quantizePositionBits: 14,
      quantizeNormalBits: 10
    }
  };
  
  const { gltf } = await processGltf(gltfRaw, options);
  fs.writeFileSync(outputPath, gltf);
  
  console.log(\`💥 Conversion Completed successfully! \`);
}
`,
    'potree': `# ======================================================================
# Drone Survey Point Cloud (LAS) - Octree Indexing Command-line Pipeline
# Converts raw LIDAR files into ultra-fast indexed cloud streaming format
# ======================================================================

# 1. 원본 대용량 LAS 파일을 PotreeConverter를 활용해 옥트리 구조로 공간 분할 인덱싱 진행
# -o: 출력 경로
# --method: 옥트리 가속 방식 (Poisson / Poisson_average)
# --spacing: 포인트간 권장 간격 (단위 m)

PotreeConverter.exe \\
  -i "./raw_survey/site_scan_dike_2gb.las" \\
  -o "./web_dist/pointcloud_site" \\
  --method POISSON_AVERAGE \\
  --spacing 0.05 \\
  --projection "+proj=utm +zone=52 +ellps=WGS84 +datum=WGS84 +units=m +no_defs" \\
  --levels 8

echo "🎉 Point Cloud Decimation & Octree indexing finished."
echo "출력된 ./web_dist/pointcloud_site/metadata.json 과 bin 파일들을 웹 서버에 로드하세요."
`,
    'python-blender': `# ======================================================================
# Blender Python Headless Script for Automated CAD/RVT Simplification
# - Removes unseen interior parts (Pipes behind walls, sub-fixtures)
# ======================================================================
import bpy
import os

def optimize_bim_fbx(input_path, output_path):
    print("Headless Blender active: Importing raw FBX...")
    bpy.ops.import_scene.fbx(filepath=input_path)
    
    # 1. 배면 가림 제거 (Occlusion Decimation) 및 결합
    bpy.ops.object.select_all(action='DESELECT')
    
    # 볼트나 지나치게 디테일한 부속 구조 선별 단순화 (Decimate modifier)
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            # 부재의 폴리곤 수가 5,000개 이상인 경우 기하 단순화
            if len(obj.data.polygons) > 5000:
                print(f"Simplifying mesh: {obj.name}")
                modifier = obj.modifiers.new(name="Decimate", type='DECIMATE')
                modifier.ratio = 0.15  # 폴리곤 85% 대포 감소 및 병합
                bpy.context.view_layer.objects.active = obj
                bpy.ops.object.modifier_apply(modifier="Decimate")
                
    # 2. Web용 GLB 파일로 압축 인코딩 출력
    print("Exporting optimized glb...")
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format='GLB',
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=10,
        export_normals=True
    )

optimize_bim_fbx("/raw/heavy_building.fbx", "/optimized/building_web.glb")
`
  };

  // Run conversion pipeline animation
  const handleStartConversion = (preset) => {
    setSelectedPresetFile(preset);
    setIsProcessing(true);
    setCurrentStep(0);
    setProcessProgress(0);
    setProcessProgressStats(null);
  };

  useEffect(() => {
    if (!isProcessing) return;

    const timer = setInterval(() => {
      setProcessProgress(prev => {
        if (prev >= 100) {
          clearInterval(timer);
          setIsProcessing(false);
          setProcessProgressStats({
            timeElapsed: '4.82초',
            finalSize: selectedPresetFile.reducedSize,
            efficiency: selectedPresetFile.reduction,
            objectsParsed: selectedPresetFile.elementsCount,
            status: 'success'
          });
          return 100;
        }
        
        // Progress incremental logic
        const nextProgress = prev + 4;
        
        // Match progress percentage with the 5 steps
        const stepIndex = Math.min(Math.floor(nextProgress / 20), 4);
        setCurrentStep(stepIndex);
        
        return nextProgress;
      });
    }, 120);

    return () => clearInterval(timer);
  }, [isProcessing, selectedPresetFile]);

  return (
    <div className="flex h-full w-full bg-[#06090F] pt-[88px] pb-4 px-4 gap-4 overflow-hidden relative z-0">
      
      {/* LEFT: File Selection & Pipeline Simulator */}
      <div className="flex-1 flex flex-col gap-4 overflow-y-auto pr-1">
        
        {/* Title Panel */}
        <div className="glass-panel p-5 border border-slate-800/80">
          <div className="flex items-center gap-3 mb-2">
            <Cpu className="text-cyan-400 w-6 h-6 animate-pulse" />
            <h1 className="text-xl font-extrabold text-white tracking-wide">대용량 설계/측량 데이터 웹 최적화 엔진</h1>
            <span className="bg-cyan-950 text-cyan-400 border border-cyan-800/80 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
              Simulation Server
            </span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            수백 메가바이트(MB)에 달하는 <b>무거운 Revit, IFC 설계 도면 및 Lidar 3D 지형 스캔 측량 데이터</b>를 
            웹 브라우저에서 60 FPS속도로 안정적으로 구동하기 위한 전처리 파이프라인의 실시간 압축 성능 검증 장치입니다.
          </p>
        </div>

        {/* Drag & Drop Simulation */}
        <div className="glass-panel p-5 border border-slate-800/80">
          <h2 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
            <UploadCloud className="text-cyan-400 w-4.5 h-4.5" />
            1. 설계 원본(RVT / IFC / LAS) 파일 업로드 및 프리셋 선택
          </h2>
          
          {/* Preset Buttons Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
            {rawPresets.map((preset) => (
              <div 
                key={preset.id}
                onClick={() => !isProcessing && handleStartConversion(preset)}
                className={`p-4 border rounded-xl bg-slate-950/40 hover:bg-slate-900/60 transition-all cursor-pointer flex flex-col justify-between group ${
                  selectedPresetFile?.id === preset.id 
                    ? 'border-cyan-400/60 bg-cyan-950/10 shadow-lg shadow-cyan-500/5' 
                    : 'border-slate-800/80 hover:border-slate-700'
                } ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-[10px] text-cyan-400 bg-cyan-950 px-1.5 py-0.5 rounded border border-cyan-900/50 font-semibold uppercase">
                      {preset.type}
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium">{preset.surveyType}</span>
                  </div>
                  <div className="text-xs font-bold text-slate-200 group-hover:text-cyan-300 transition-colors line-clamp-1">{preset.name}</div>
                </div>
                
                <div className="flex justify-between items-center mt-3 pt-3 border-t border-slate-900">
                  <span className="text-xs text-red-400/80 font-mono font-bold flex items-center gap-1">
                    <HardDrive className="w-3.5 h-3.5" /> {preset.rawSize}
                  </span>
                  <div className="text-[10px] text-slate-400 font-bold flex items-center gap-0.5 group-hover:translate-x-1 transition-transform">
                    가공 시뮬레이션 <ArrowRight className="w-3 h-3" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Virtual File Drop Zone */}
          <div className="border border-dashed border-slate-800 rounded-xl p-6 bg-slate-950/20 text-center flex flex-col items-center justify-center hover:border-slate-700 transition-colors">
            <UploadCloud className="w-9 h-9 text-slate-600 mb-2 animate-bounce" />
            <div className="text-xs font-medium text-slate-300">내 로컬 PC에서 설계 원본 파일 드래그 & 드롭</div>
            <div className="text-[10px] text-slate-500 mt-1">IFC, RVT, LAS, LAZ, OBJ, FBX 지원 (최대 4GB)</div>
          </div>
        </div>

        {/* Pipeline Execution Animation */}
        {selectedPresetFile && (
          <div className="glass-panel p-5 border border-slate-800/80">
            <h2 className="text-sm font-bold text-slate-200 mb-4 flex items-center gap-2">
              <Zap className="text-cyan-400 w-4.5 h-4.5" />
              2. 경량화 & 렌더 가속 파이프라인 구동 현황
            </h2>

            {/* Main Progress Bar */}
            <div className="mb-4">
              <div className="flex justify-between text-xs font-mono font-bold mb-1.5">
                <span className="text-cyan-400 flex items-center gap-1.5">
                  {isProcessing ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  {isProcessing ? '경량 파이프라인 변환 처리 중...' : '최적화 가공 프로세스 완료'}
                </span>
                <span className="text-cyan-400">{processProgress}%</span>
              </div>
              <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800 p-0.5">
                <div 
                  className="progress-bar-glow h-full rounded-full transition-all duration-100 ease-out" 
                  style={{ width: `${processProgress}%` }}
                />
              </div>
            </div>

            {/* Sequential Steps Tracker */}
            <div className="space-y-3">
              {steps.map((step, idx) => {
                const isStepFinished = processProgress > (idx + 1) * 20;
                const isStepActive = isProcessing && currentStep === idx;
                
                return (
                  <div 
                    key={idx}
                    className={`p-3 rounded-lg border transition-all duration-300 ${
                      isStepFinished 
                        ? 'border-emerald-950 bg-emerald-950/5' 
                        : isStepActive 
                        ? 'border-cyan-500/40 bg-cyan-950/10 shadow-md' 
                        : 'border-slate-900/60 bg-transparent opacity-40'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        isStepFinished 
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                          : isStepActive 
                          ? 'bg-cyan-500 text-slate-950 border border-cyan-400' 
                          : 'bg-slate-900 text-slate-500'
                      }`}>
                        {isStepFinished ? '✓' : idx + 1}
                      </div>
                      <span className={`text-xs font-bold ${
                        isStepFinished ? 'text-slate-300' : isStepActive ? 'text-cyan-400' : 'text-slate-500'
                      }`}>
                        {step.label}
                      </span>
                    </div>
                    {isStepActive && (
                      <p className="text-[11px] text-slate-400 leading-relaxed mt-1.5 pl-7 animate-fade-in">
                        {step.desc}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>

      {/* RIGHT: Compression Dashboard & CLI Manual */}
      <div className="w-96 flex flex-col gap-4 overflow-y-auto pr-1">
        
        {/* Pipeline Results Dashboard */}
        <div className="glass-panel p-5 border border-slate-800/80">
          <h2 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
            <BarChart4 className="text-cyan-400 w-4.5 h-4.5" />
            3. 데이터 가공 리포트 (Metrics)
          </h2>

          {processStats ? (
            <div className="space-y-4">
              
              {/* Graphic Comparison */}
              <div className="p-4 bg-slate-950 border border-slate-900 rounded-xl space-y-3.5">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>초기 설계 데이터 용량</span>
                    <span className="font-mono text-red-400 font-bold">{selectedPresetFile.rawSize}</span>
                  </div>
                  <div className="w-full bg-slate-900 rounded-full h-2">
                    <div className="bg-red-500 h-full rounded-full" style={{ width: '100%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>최적화 완료 웹 전송 용량</span>
                    <span className="font-mono text-cyan-400 font-bold">{selectedPresetFile.reducedSize}</span>
                  </div>
                  <div className="w-full bg-slate-900 rounded-full h-2">
                    <div className="bg-cyan-400 h-full rounded-full" style={{ width: '2.5%' }} />
                  </div>
                </div>
              </div>

              {/* Compression rate badge */}
              <div className="p-4 bg-gradient-to-br from-cyan-950/20 to-blue-950/20 border border-cyan-500/20 rounded-xl flex items-center justify-between shadow-lg">
                <div>
                  <div className="text-[10px] text-cyan-400 uppercase font-extrabold tracking-wider">무손실 압축율</div>
                  <div className="text-2xl font-black text-white mt-0.5">{processStats.efficiency}</div>
                </div>
                <div className="p-2 bg-cyan-500/10 border border-cyan-500/20 rounded-lg text-cyan-400">
                  <Sparkles className="w-6 h-6 animate-pulse" />
                </div>
              </div>

              {/* Metadata details */}
              <div className="space-y-2 border-t border-slate-900 pt-3">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">총 처리된 객체/포인트 수</span>
                  <span className="text-slate-200 font-semibold">{processStats.objectsParsed}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">클라우드 변환 소요 시간</span>
                  <span className="text-slate-200 font-semibold font-mono">{processStats.timeElapsed}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">속성 무손실 매핑율</span>
                  <span className="text-emerald-400 font-semibold">100.0% Perfect</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">웹 예상 렌더링 프레임</span>
                  <span className="text-cyan-400 font-semibold">60 FPS (Stable)</span>
                </div>
              </div>

              {/* Download ready glb */}
              <button 
                onClick={() => alert('웹으로 고밀도 가공 완료된 정밀 3D .glb 에셋이 브라우저 로컬 캐시에 저장되었습니다.')}
                className="w-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold py-3 px-4 rounded-lg flex items-center justify-center gap-2 transition-all shadow-lg text-xs"
              >
                <Download className="w-4 h-4" />
                <span>압축본 (.glb) 에셋 시뮬레이션 다운로드</span>
              </button>
            </div>
          ) : (
            <div className="border border-slate-900 bg-slate-950/20 rounded-xl p-8 text-center flex flex-col items-center justify-center">
              <BarChart4 className="w-9 h-9 text-slate-700 mb-2" />
              <p className="text-xs text-slate-500 leading-relaxed">
                상단의 원본 설계 프리셋 파일을 클릭하면 실시간 파이프라인 가공 분석 리포트가 여기에 생성됩니다.
              </p>
            </div>
          )}
        </div>

        {/* Technical CLI integration Manual */}
        <div className="glass-panel p-5 border border-slate-800/80 flex-1 flex flex-col min-h-0">
          <div className="flex items-center gap-2 mb-3">
            <Terminal className="text-cyan-400 w-4.5 h-4.5" />
            <h2 className="text-sm font-bold text-slate-200">4. 대용량 변환 CLI 자동화 가이드</h2>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
            실제 백엔드 서버나 CI/CD 파이프라인에서 파일 업로드와 동시에 즉시 경량화를 가동하기 위한 자동화 핵심 코드 조각입니다.
          </p>

          {/* Source Tabs */}
          <div className="flex border-b border-slate-900 mb-2 gap-1">
            <button 
              onClick={() => setActiveCodeTab('nodejs-ifc')}
              className={`px-2.5 py-1.5 text-[10px] font-bold rounded-t transition-colors ${
                activeCodeTab === 'nodejs-ifc' 
                  ? 'bg-slate-900 text-cyan-400 border border-slate-800 border-b-transparent' 
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              NodeJS (BIM)
            </button>
            <button 
              onClick={() => setActiveCodeTab('potree')}
              className={`px-2.5 py-1.5 text-[10px] font-bold rounded-t transition-colors ${
                activeCodeTab === 'potree' 
                  ? 'bg-slate-900 text-cyan-400 border border-slate-800 border-b-transparent' 
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              Potree (측량)
            </button>
            <button 
              onClick={() => setActiveCodeTab('python-blender')}
              className={`px-2.5 py-1.5 text-[10px] font-bold rounded-t transition-colors ${
                activeCodeTab === 'python-blender' 
                  ? 'bg-slate-900 text-cyan-400 border border-slate-800 border-b-transparent' 
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              Blender CLI (CAD)
            </button>
          </div>

          {/* Active Code View */}
          <div className="flex-1 overflow-y-auto bg-slate-950 border border-slate-900 rounded-lg p-3 font-mono text-[9px] text-slate-300 leading-normal relative select-text">
            <pre className="whitespace-pre">
              {codeTemplates[activeCodeTab]}
            </pre>
            <button 
              onClick={() => {
                navigator.clipboard.writeText(codeTemplates[activeCodeTab]);
                alert('스크립트가 클립보드에 복사되었습니다.');
              }}
              className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-[9px] text-slate-400 border border-slate-800"
            >
              복사
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between text-[10px] text-slate-500">
            <span>라이선스: MIT Open Source</span>
            <a href="https://github.com/ifcjs" target="_blank" rel="noreferrer" className="text-cyan-500/80 hover:underline flex items-center gap-0.5">
              관련 Github <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>

        </div>

      </div>

    </div>
  );
}
