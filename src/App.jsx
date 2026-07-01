import React, { useState } from 'react';
import BimViewer from './components/BimViewer';
import DataPipeline from './components/DataPipeline';
import { 
  Building2, 
  Cpu, 
  Workflow, 
  HardDrive, 
  Layers, 
  Smartphone, 
  Users,
  Compass,
  FileCode
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState('viewer'); // 'viewer', 'pipeline'

  return (
    <div className="w-screen h-screen bg-[#06090F] overflow-hidden text-[#E2E8F0] relative font-sans">
      
      {/* Background Decorative Glow */}
      <div className="absolute top-[-25%] left-[-15%] w-[60%] h-[60%] rounded-full bg-cyan-950/15 blur-[150px] pointer-events-none z-0" />
      <div className="absolute bottom-[-15%] right-[-15%] w-[50%] h-[50%] rounded-full bg-blue-950/10 blur-[130px] pointer-events-none z-0" />

      {/* TOP INTEGRATED FLOATING HEADER - Aligns perfectly with panels (top-4 left-4 right-4) */}
      <header className="absolute top-4 left-4 right-4 h-14 glass-panel border border-white/10 px-6 flex items-center justify-between z-20 shadow-2xl rounded-xl transition-all duration-300">
        
        {/* Logo and App Title */}
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-lg shadow-lg shadow-cyan-500/20">
            <Building2 className="text-slate-950 w-4 h-4 font-bold" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-white tracking-wider uppercase">Archi-View Enterprise</span>
              <span className="bg-emerald-950/80 text-emerald-400 border border-emerald-800/40 rounded px-1.5 py-0.5 text-[8px] font-mono font-bold uppercase animate-pulse">
                v2.4 Live
              </span>
            </div>
            <div className="text-[9.5px] text-slate-400 font-medium">건설 측량 및 고성능 BIM 원본 가속 통합 플랫폼</div>
          </div>
        </div>

        {/* INTERACTIVE NAVIGATION TABS */}
        <div className="flex bg-slate-950/80 border border-white/5 rounded-lg p-1 items-center gap-1 shadow-inner">
          <button
            onClick={() => setActiveTab('viewer')}
            className={`px-4 py-1.5 rounded-md flex items-center gap-2 text-xs font-bold transition-all ${
              activeTab === 'viewer' 
                ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/40'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>BIM 현장 3D 뷰어</span>
          </button>

          <button
            onClick={() => setActiveTab('pipeline')}
            className={`px-4 py-1.5 rounded-md flex items-center gap-2 text-xs font-bold transition-all ${
              activeTab === 'pipeline' 
                ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 shadow-md shadow-cyan-500/20' 
                : 'text-slate-400 hover:text-white hover:bg-slate-900/40'
            }`}
          >
            <Workflow className="w-3.5 h-3.5" />
            <span>대용량 전처리 파이프라인</span>
          </button>
        </div>

        {/* Portal Metrics */}
        <div className="hidden lg:flex items-center gap-5 text-right">
          <div className="border-r border-slate-800/80 pr-4">
            <div className="text-[8.5px] text-slate-500 uppercase font-bold tracking-wider">평균 압축 가속</div>
            <div className="text-xs font-black text-cyan-400">98.0% 경량감소</div>
          </div>
          <div className="border-r border-slate-800/80 pr-4">
            <div className="text-[8.5px] text-slate-500 uppercase font-bold tracking-wider">지원 단말 환경</div>
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1">
              <Smartphone className="w-3 h-3 text-slate-400" /> 모바일/태블릿 가속
            </div>
          </div>
          <div>
            <div className="text-[8.5px] text-slate-500 uppercase font-bold tracking-wider">접속 보안 등급</div>
            <div className="text-xs font-bold text-emerald-400 flex items-center gap-1">
              <Users className="w-3 h-3 text-emerald-400" /> 현장 감리/실무자 모드
            </div>
          </div>
        </div>

      </header>

      {/* DYNAMIC CONTENT AREA - absolute cover for full screen integration */}
      <main className="w-full h-full overflow-hidden relative z-0">
        {activeTab === 'viewer' ? <BimViewer /> : <DataPipeline />}
      </main>

    </div>
  );
}
