import React, { useState } from 'react';
import { 
  BrainCircuit, 
  LayoutDashboard, 
  Activity, 
  LineChart, 
  ArrowDownToLine, 
  ActivitySquare, 
  Settings,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Globe,
  PanelTop,
  AlertTriangle,
  Lightbulb,
  Zap
} from 'lucide-react';
import './_group.css'; // Will create this file if needed, or just let it fail gracefully if empty

export function ElectricEdge() {
  const [sidebarExpanded, setSidebarExpanded] = useState(true);

  return (
    <div className="flex h-screen w-full bg-[#030712] text-slate-300 font-sans selection:bg-[#3b82f6] selection:text-white overflow-hidden">
      {/* Sidebar */}
      <aside 
        className={`${sidebarExpanded ? 'w-60' : 'w-20'} flex-shrink-0 bg-[#0a0a1a] border-r border-[#1e1e3a] transition-all duration-300 flex flex-col z-20 shadow-[4px_0_24px_rgba(0,0,0,0.5)]`}
      >
        <div className="h-16 flex items-center px-4 border-b border-[#1e1e3a] justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#3b82f6] to-[#1d4ed8] flex items-center justify-center shadow-[0_0_15px_rgba(59,130,246,0.5)] flex-shrink-0">
              <BrainCircuit className="w-5 h-5 text-white" />
            </div>
            {sidebarExpanded && <span className="text-white font-bold tracking-wide whitespace-nowrap">TraderBoard</span>}
          </div>
        </div>

        <nav className="flex-1 py-6 px-3 flex flex-col gap-2 overflow-y-auto">
          <NavItem icon={<LayoutDashboard size={20} />} label="Dashboard" active expanded={sidebarExpanded} />
          <NavItem icon={<Activity size={20} />} label="Trades" expanded={sidebarExpanded} />
          <NavItem icon={<LineChart size={20} />} label="Behavior" expanded={sidebarExpanded} />
          <NavItem icon={<ArrowDownToLine size={20} />} label="Import" expanded={sidebarExpanded} />
          <NavItem icon={<ActivitySquare size={20} />} label="Source Health" expanded={sidebarExpanded} />
          <NavItem icon={<Settings size={20} />} label="Settings" expanded={sidebarExpanded} />
        </nav>

        <div className="p-4 border-t border-[#1e1e3a] flex flex-col gap-4">
          {sidebarExpanded ? (
            <>
              <div className="flex items-center justify-between text-xs text-slate-400 font-medium px-2">
                <span>PREFERENCES</span>
              </div>
              <div className="flex items-center justify-between px-2">
                <Globe size={16} className="text-slate-500" />
                <span className="text-xs">EN</span>
              </div>
              <div className="flex items-center justify-between px-2">
                <Moon size={16} className="text-slate-500" />
                <div className="w-8 h-4 bg-[#1e1e3a] rounded-full relative cursor-pointer">
                  <div className="absolute right-1 top-0.5 w-3 h-3 bg-[#3b82f6] rounded-full shadow-[0_0_8px_rgba(59,130,246,0.8)]"></div>
                </div>
              </div>
              <div className="flex items-center justify-between px-2">
                <PanelTop size={16} className="text-slate-500" />
                <div className="w-8 h-4 bg-[#1e1e3a] rounded-full relative cursor-pointer">
                  <div className="absolute left-1 top-0.5 w-3 h-3 bg-slate-500 rounded-full"></div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-4 items-center">
              <Globe size={18} className="text-slate-500" />
              <Moon size={18} className="text-[#3b82f6]" />
              <PanelTop size={18} className="text-slate-500" />
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#1d4ed8]/10 via-[#030712] to-[#030712] pointer-events-none"></div>
        
        <header className="h-16 flex-shrink-0 border-b border-[#1e1e3a]/50 flex items-center px-8 z-10 backdrop-blur-sm bg-[#030712]/80">
          <h1 className="text-xl font-bold text-white tracking-wide">Command Center</h1>
        </header>

        <div className="flex-1 overflow-y-auto p-8 z-10">
          <div className="max-w-6xl mx-auto space-y-8">
            
            {/* Stats Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
              <StatCard 
                title="NET PNL" 
                value="-$12" 
                status="danger" 
                glowColor="rgba(239, 68, 68, 0.4)"
              />
              <StatCard 
                title="WIN RATE" 
                value="0.3%" 
                status="warning" 
                glowColor="rgba(234, 179, 8, 0.4)"
              />
              <StatCard 
                title="BEHAVIOR SCORE" 
                value="57" 
                subtitle="mixed"
                status="warning" 
                glowColor="rgba(234, 179, 8, 0.4)"
              />
              <StatCard 
                title="DISCIPLINE SIGNAL" 
                value="Slipping" 
                status="warning" 
                glowColor="rgba(234, 179, 8, 0.4)"
              />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
              
              {/* Left Column (Controls + Calendar) */}
              <div className="xl:col-span-2 space-y-6">
                
                {/* Controls Row */}
                <div className="flex items-center justify-between bg-[#0a0a1a]/80 backdrop-blur p-4 rounded-xl border border-[#1e1e3a] shadow-lg">
                  <div className="flex items-center gap-4">
                    <div className="flex bg-[#030712] rounded-lg p-1 border border-[#1e1e3a]">
                      <button className="px-3 py-1 text-xs font-semibold rounded-md text-slate-400 hover:text-white transition-colors">Year</button>
                      <button className="px-3 py-1 text-xs font-semibold rounded-md bg-[#3b82f6] text-white shadow-[0_0_10px_rgba(59,130,246,0.4)]">Month</button>
                    </div>
                    
                    <div className="flex items-center gap-3">
                      <button className="p-1 hover:bg-[#1e1e3a] rounded transition-colors text-slate-400 hover:text-white"><ChevronLeft size={16} /></button>
                      <span className="font-bold text-white tracking-wider">MAY 2026</span>
                      <button className="p-1 hover:bg-[#1e1e3a] rounded transition-colors text-slate-400 hover:text-white"><ChevronRight size={16} /></button>
                    </div>
                    
                    <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-[#eab308]/10 border border-[#eab308]/30">
                      <span className="text-xs text-slate-300">avg 57</span>
                      <span className="w-1 h-1 rounded-full bg-slate-500"></span>
                      <span className="text-xs font-bold text-[#eab308]">mixed</span>
                    </div>
                  </div>
                  
                  <div className="flex bg-[#030712] rounded-lg p-1 border border-[#1e1e3a]">
                    <button className="px-3 py-1 text-xs font-semibold rounded-md bg-[#1e1e3a] text-white">Behavior</button>
                    <button className="px-3 py-1 text-xs font-semibold rounded-md text-slate-400 hover:text-white transition-colors">P&L</button>
                  </div>
                </div>

                {/* Calendar Grid */}
                <div className="bg-[#0a0a1a]/80 backdrop-blur rounded-xl border border-[#1e1e3a] p-6 shadow-lg relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#3b82f6] to-transparent opacity-50"></div>
                  
                  <div className="grid grid-cols-7 gap-px mb-4">
                    {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map(day => (
                      <div key={day} className="text-center text-[10px] font-bold tracking-widest text-slate-500">{day}</div>
                    ))}
                  </div>
                  
                  <div className="grid grid-cols-7 gap-3">
                    {/* Empty padding for start of May 2026 (Friday start) */}
                    <div className="aspect-square"></div>
                    <div className="aspect-square"></div>
                    <div className="aspect-square"></div>
                    <div className="aspect-square"></div>
                    <div className="aspect-square"></div>
                    
                    {/* Day 1: Score 57, Amber */}
                    <CalendarDay date={1} score={57} status="warning" />
                    {/* Day 2: Score 57, Amber */}
                    <CalendarDay date={2} score={57} status="warning" />
                    
                    {/* Day 3: Today */}
                    <div className="aspect-square rounded-lg border-2 border-[#3b82f6] shadow-[0_0_15px_rgba(59,130,246,0.4)] flex flex-col p-2 relative bg-[#3b82f6]/5 overflow-hidden group hover:bg-[#3b82f6]/10 transition-colors cursor-pointer">
                      <span className="text-xs font-bold text-[#3b82f6]">3</span>
                      <div className="absolute inset-x-0 bottom-2 flex justify-center">
                        <span className="text-[10px] font-bold text-[#3b82f6] opacity-0 group-hover:opacity-100 transition-opacity">LOG</span>
                      </div>
                    </div>

                    {/* Rest of the month (empty) */}
                    {Array.from({length: 28}, (_, i) => i + 4).map(day => (
                      <div key={day} className="aspect-square rounded-lg border border-[#1e1e3a] bg-[#030712]/50 flex flex-col p-2 hover:border-[#1e1e3a] hover:bg-[#1e1e3a]/30 transition-colors cursor-pointer">
                        <span className="text-xs text-slate-600 font-medium">{day}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column (AI Coach) */}
              <div className="space-y-6">
                <div className="flex items-center gap-2 mb-2">
                  <Zap className="text-[#3b82f6] w-5 h-5" />
                  <h2 className="text-lg font-bold text-white tracking-wide">SYSTEM INSIGHTS</h2>
                </div>
                
                <div className="flex flex-col gap-4">
                  <InsightCard 
                    title="POST-WIN POSITION ESCALATION"
                    type="warning"
                    description="You are sizing up immediately after winning trades. Your average position size increases by 45% after a win, leading to outsized drawdowns when mean reversion hits."
                  />
                  <InsightCard 
                    title="FEES ARE A MEANINGFUL DRAG"
                    type="warning"
                    description="In the last 30 days, fees consumed 18% of your gross profit. Consider adjusting your limit order placement to capture more maker rebates."
                  />
                  <InsightCard 
                    title="YOU PERFORM BETTER ON ACTIVE DAYS"
                    type="positive"
                    description="When taking >5 trades, your win rate improves by 12%. Your system thrives in high-volume environments."
                  />
                </div>
              </div>

            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

// Subcomponents

function NavItem({ icon, label, active = false, expanded = true }: { icon: React.ReactNode, label: string, active?: boolean, expanded?: boolean }) {
  return (
    <div className={`
      flex items-center p-3 rounded-lg cursor-pointer transition-all duration-200 group relative
      ${active ? 'bg-[#3b82f6]/10 text-[#3b82f6]' : 'text-slate-400 hover:bg-[#1e1e3a] hover:text-white'}
    `}>
      {active && (
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#3b82f6] rounded-r-md shadow-[0_0_8px_rgba(59,130,246,0.8)]"></div>
      )}
      <div className={`flex-shrink-0 ${active ? 'text-[#3b82f6]' : 'text-slate-400 group-hover:text-white'}`}>
        {icon}
      </div>
      {expanded && (
        <span className={`ml-3 font-semibold tracking-wide text-sm whitespace-nowrap ${active ? 'text-white' : ''}`}>
          {label}
        </span>
      )}
    </div>
  );
}

function StatCard({ title, value, subtitle, status, glowColor }: { title: string, value: string, subtitle?: string, status: 'danger' | 'warning' | 'positive', glowColor: string }) {
  const colorClass = 
    status === 'danger' ? 'text-red-500' : 
    status === 'warning' ? 'text-amber-400' : 
    'text-[#3b82f6]'; // green/cyan normally for positive, but electric blue fits the theme

  const bgBorder = 
    status === 'danger' ? 'border-red-500/20 bg-red-500/5' : 
    status === 'warning' ? 'border-amber-400/20 bg-amber-400/5' : 
    'border-[#3b82f6]/20 bg-[#3b82f6]/5';

  return (
    <div 
      className={`relative p-6 rounded-xl border ${bgBorder} bg-[#0a0a1a]/80 backdrop-blur overflow-hidden group`}
      style={{
        boxShadow: `0 8px 32px -12px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(255,255,255,0.02)`
      }}
    >
      <div 
        className="absolute top-0 right-0 w-32 h-32 rounded-full blur-[50px] opacity-20 group-hover:opacity-40 transition-opacity duration-500 pointer-events-none"
        style={{ backgroundColor: status === 'danger' ? '#ef4444' : status === 'warning' ? '#fbbf24' : '#3b82f6' }}
      ></div>
      
      <div className="relative z-10">
        <h3 className="text-xs font-bold text-slate-400 tracking-[0.2em] mb-2">{title}</h3>
        <div className="flex items-baseline gap-2">
          <span className={`text-4xl font-black tracking-tight ${colorClass} drop-shadow-[0_0_15px_${glowColor}]`}>
            {value}
          </span>
          {subtitle && (
            <span className={`text-sm font-bold uppercase ${colorClass} opacity-80`}>
              {subtitle}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function CalendarDay({ date, score, status }: { date: number, score: number, status: 'danger' | 'warning' | 'positive' }) {
  const bg = 
    status === 'danger' ? 'bg-red-500/20 border-red-500/40' : 
    status === 'warning' ? 'bg-amber-400/20 border-amber-400/40' : 
    'bg-[#3b82f6]/20 border-[#3b82f6]/40';

  const text = 
    status === 'danger' ? 'text-red-400' : 
    status === 'warning' ? 'text-amber-400' : 
    'text-[#3b82f6]';
    
  const glow = 
    status === 'danger' ? 'shadow-[inset_0_0_15px_rgba(239,68,68,0.2)]' : 
    status === 'warning' ? 'shadow-[inset_0_0_15px_rgba(251,191,36,0.2)]' : 
    'shadow-[inset_0_0_15px_rgba(59,130,246,0.2)]';

  return (
    <div className={`aspect-square rounded-lg border ${bg} ${glow} flex flex-col p-2 relative overflow-hidden group cursor-pointer transition-all hover:scale-105 hover:z-10`}>
      <span className="text-xs font-bold text-white z-10">{date}</span>
      <div className="absolute inset-0 flex items-center justify-center pt-2 z-0">
        <span className={`text-xl font-black opacity-30 ${text}`}>{score}</span>
      </div>
      <div className="absolute inset-x-0 bottom-1 flex justify-center z-10">
        <div className={`h-1 w-6 rounded-full opacity-60 ${
          status === 'danger' ? 'bg-red-500' : 
          status === 'warning' ? 'bg-amber-400' : 'bg-[#3b82f6]'
        }`}></div>
      </div>
    </div>
  );
}

function InsightCard({ title, type, description }: { title: string, type: 'warning' | 'positive', description: string }) {
  const borderColor = type === 'warning' ? 'border-amber-400' : 'border-[#3b82f6]';
  const iconColor = type === 'warning' ? 'text-amber-400' : 'text-[#3b82f6]';
  const bgColor = type === 'warning' ? 'bg-amber-400/5' : 'bg-[#3b82f6]/5';
  
  return (
    <div className={`relative p-5 rounded-xl border border-[#1e1e3a] bg-[#0a0a1a]/80 backdrop-blur overflow-hidden group`}>
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${borderColor} bg-opacity-100`}></div>
      <div className={`absolute inset-0 ${bgColor} opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none`}></div>
      
      <div className="flex gap-4 relative z-10">
        <div className="mt-1 flex-shrink-0">
          {type === 'warning' ? (
            <AlertTriangle className={`w-5 h-5 ${iconColor} drop-shadow-[0_0_8px_currentColor]`} />
          ) : (
            <Lightbulb className={`w-5 h-5 ${iconColor} drop-shadow-[0_0_8px_currentColor]`} />
          )}
        </div>
        <div>
          <h3 className={`text-sm font-bold tracking-wider mb-2 ${iconColor}`}>{title}</h3>
          <p className="text-sm text-slate-300 leading-relaxed font-medium opacity-90">
            {description}
          </p>
        </div>
      </div>
    </div>
  );
}
