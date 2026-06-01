import React, { useState } from "react";
import { 
  BrainCircuit, 
  LayoutDashboard, 
  LineChart, 
  Activity, 
  Download, 
  ServerCrash, 
  Settings,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Lightbulb,
  CheckSquare
} from "lucide-react";

export function Terminal() {
  const [activeNav, setActiveNav] = useState("Dashboard");

  return (
    <div className="flex h-screen w-full bg-[#0c0c0c] text-[#a3a3a3] font-mono text-sm selection:bg-[#00ff88] selection:text-black overflow-hidden">
      {/* Sidebar */}
      <div className="w-[240px] border-r border-[#333] flex flex-col shrink-0">
        <div className="p-4 border-b border-[#333] flex items-center gap-3 text-white">
          <BrainCircuit size={18} className="text-[#00ff88]" />
          <span className="font-bold tracking-widest uppercase text-[#00ff88]">TraderBoard</span>
        </div>
        
        <div className="flex-1 overflow-y-auto py-4 flex flex-col gap-1 px-2">
          {[
            { id: "Dashboard", icon: LayoutDashboard },
            { id: "Trades", icon: LineChart },
            { id: "Behavior", icon: Activity },
            { id: "Import", icon: Download },
            { id: "Source Health", icon: ServerCrash },
            { id: "Settings", icon: Settings },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveNav(item.id)}
              className={`flex items-center gap-3 px-3 py-2 text-left transition-colors border border-transparent ${
                activeNav === item.id 
                  ? "bg-[#1a1a1a] text-[#00ff88] border-[#00ff88]" 
                  : "hover:bg-[#1a1a1a] hover:text-white"
              }`}
            >
              <item.icon size={16} />
              <span className="uppercase text-xs">{item.id}</span>
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-[#333] flex flex-col gap-2 text-xs">
          <div className="flex justify-between items-center">
            <span>LANG</span>
            <span className="text-white">EN-US</span>
          </div>
          <div className="flex justify-between items-center">
            <span>THEME</span>
            <span className="text-[#00ff88]">DARK</span>
          </div>
          <div className="flex justify-between items-center">
            <span>MODE</span>
            <span className="text-white">SIDEBAR</span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Header */}
        <div className="h-12 border-b border-[#333] flex items-center px-6 justify-between shrink-0">
          <div className="text-white uppercase tracking-wider text-xs">
            System / {activeNav} / <span className="text-[#00ff88]">Active</span>
          </div>
          <div className="text-xs">
            CONNECTION: <span className="text-[#00ff88]">SECURE</span>
          </div>
        </div>

        {/* Scrollable Area */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
          
          {/* Stat Cards */}
          <div className="grid grid-cols-4 gap-4">
            <StatCard label="NET PNL" value="-$12.00" valueColor="text-[#ff3333]" />
            <StatCard label="WIN RATE" value="0.3%" valueColor="text-[#f59e0b]" />
            <StatCard label="BEHAVIOR SCORE" value="57/100" subValue="MIXED" valueColor="text-[#f59e0b]" />
            <StatCard label="DISCIPLINE SIGNAL" value="SLIPPING" valueColor="text-[#f59e0b]" />
          </div>

          {/* Main Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            
            {/* Calendar Section */}
            <div className="xl:col-span-2 flex flex-col border border-[#333] bg-[#0f0f0f]">
              {/* Controls */}
              <div className="flex justify-between items-center p-3 border-b border-[#333] bg-[#141414]">
                <div className="flex items-center border border-[#333]">
                  <button className="px-3 py-1 text-xs hover:bg-[#333] text-white">YEAR</button>
                  <button className="px-3 py-1 text-xs bg-[#333] text-[#00ff88] border-l border-[#333]">MONTH</button>
                </div>
                
                <div className="flex items-center gap-4 text-white uppercase text-sm">
                  <button className="hover:text-[#00ff88]"><ChevronLeft size={16} /></button>
                  <span>MAY 2026</span>
                  <button className="hover:text-[#00ff88]"><ChevronRight size={16} /></button>
                </div>

                <div className="flex items-center border border-[#333]">
                  <button className="px-3 py-1 text-xs bg-[#333] text-[#00ff88]">BEHAVIOR</button>
                  <button className="px-3 py-1 text-xs hover:bg-[#333] text-white border-l border-[#333]">P&L</button>
                </div>
              </div>

              {/* Grid */}
              <div className="p-4">
                <div className="grid grid-cols-7 gap-[1px] bg-[#333] border border-[#333]">
                  {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(day => (
                    <div key={day} className="bg-[#0c0c0c] p-2 text-center text-xs text-[#555]">{day}</div>
                  ))}
                  
                  {/* Empty days from previous month */}
                  {[...Array(5)].map((_, i) => (
                    <div key={`prev-${i}`} className="bg-[#0c0c0c] aspect-square p-2 opacity-20"></div>
                  ))}
                  
                  {/* May 1 - Score 57 */}
                  <div className="bg-[#0c0c0c] aspect-square p-1 relative border border-[#f59e0b]/30">
                    <span className="text-[#555] text-xs">1</span>
                    <div className="absolute inset-0 flex items-center justify-center text-xl text-[#f59e0b]">57</div>
                  </div>
                  
                  {/* May 2 - Score 57 */}
                  <div className="bg-[#0c0c0c] aspect-square p-1 relative border border-[#f59e0b]/30">
                    <span className="text-[#555] text-xs">2</span>
                    <div className="absolute inset-0 flex items-center justify-center text-xl text-[#f59e0b]">57</div>
                  </div>

                  {/* May 3 - Today */}
                  <div className="bg-[#0c0c0c] aspect-square p-1 relative border border-[#00eeff]">
                    <span className="text-[#00eeff] text-xs">3</span>
                  </div>

                  {/* Rest of the month */}
                  {[...Array(28)].map((_, i) => (
                    <div key={`empty-${i}`} className="bg-[#0c0c0c] aspect-square p-1 border border-transparent">
                      <span className="text-[#333] text-xs">{i + 4}</span>
                    </div>
                  ))}
                </div>
                
                <div className="mt-4 flex items-center gap-2 text-xs">
                  <span className="text-[#555]">MONTHLY AVG:</span>
                  <span className="text-[#f59e0b]">57</span>
                  <span className="text-[#f59e0b] border border-[#f59e0b]/50 px-1 ml-2">MIXED</span>
                </div>
              </div>
            </div>

            {/* AI Coach */}
            <div className="flex flex-col border border-[#333] bg-[#0f0f0f]">
              <div className="p-3 border-b border-[#333] flex items-center gap-2 bg-[#141414]">
                <BrainCircuit size={16} className="text-[#00eeff]" />
                <span className="text-white text-xs tracking-widest uppercase">Coach Readout</span>
              </div>
              <div className="p-4 flex flex-col gap-4">
                
                <div className="border border-[#f59e0b]/30 bg-[#f59e0b]/5 p-3 flex gap-3">
                  <AlertTriangle size={16} className="text-[#f59e0b] shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-1">
                    <span className="text-[#f59e0b] text-xs font-bold tracking-wider">WARNING: POST-WIN ESCALATION</span>
                    <span className="text-xs text-[#a3a3a3] leading-relaxed">Risk parameters breached following consecutive positive trades. Position sizing increased by 40% vs baseline.</span>
                  </div>
                </div>

                <div className="border border-[#f59e0b]/30 bg-[#f59e0b]/5 p-3 flex gap-3">
                  <AlertTriangle size={16} className="text-[#f59e0b] shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-1">
                    <span className="text-[#f59e0b] text-xs font-bold tracking-wider">WARNING: FEE DRAG</span>
                    <span className="text-xs text-[#a3a3a3] leading-relaxed">Transaction costs are consuming a meaningful percentage of gross PnL. Consider execution optimization.</span>
                  </div>
                </div>

                <div className="border border-[#00eeff]/30 bg-[#00eeff]/5 p-3 flex gap-3">
                  <Lightbulb size={16} className="text-[#00eeff] shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-1">
                    <span className="text-[#00eeff] text-xs font-bold tracking-wider">INSIGHT: OPTIMAL ACTIVITY</span>
                    <span className="text-xs text-[#a3a3a3] leading-relaxed">Performance metrics peak during high-activity sessions. Edge is concentrated in volatile periods.</span>
                  </div>
                </div>

              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, subValue, valueColor }: { label: string, value: string, subValue?: string, valueColor: string }) {
  return (
    <div className="border border-[#333] bg-[#0f0f0f] p-4 flex flex-col gap-2 relative overflow-hidden group hover:border-[#555] transition-colors">
      <div className="text-xs tracking-wider text-[#777] uppercase">{label}</div>
      <div className="flex items-end gap-3">
        <div className={`text-3xl font-light tracking-tighter ${valueColor}`}>{value}</div>
        {subValue && (
          <div className={`text-[10px] px-1 border uppercase mb-1 ${valueColor.replace('text-', 'border-').replace('text-', 'text-')}/50 ${valueColor}`}>
            {subValue}
          </div>
        )}
      </div>
      <div className="absolute top-0 right-0 w-2 h-2 border-l border-b border-[#333] group-hover:border-[#00ff88] transition-colors"></div>
    </div>
  );
}
