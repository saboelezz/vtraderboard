import React, { useState } from 'react';
import { 
  BrainCircuit, LayoutDashboard, LineChart, Activity, Download, 
  HeartPulse, Settings, ChevronLeft, ChevronRight, Globe, Moon, 
  PanelTop, AlertTriangle, ArrowUpRight, Target, Sparkles, BookOpen
} from 'lucide-react';

export function WarmJournal() {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex h-screen w-full overflow-hidden text-[#4a4238]" style={{ backgroundColor: '#faf8f4', fontFamily: 'system-ui, sans-serif' }}>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,500;0,600;1,400&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap');
        
        .font-serif {
          font-family: 'Lora', serif;
        }
        .font-sans {
          font-family: 'Plus Jakarta Sans', sans-serif;
        }
        
        ::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        ::-webkit-scrollbar-track {
          background: transparent;
        }
        ::-webkit-scrollbar-thumb {
          background: #e2dcd0;
          border-radius: 4px;
        }
        ::-webkit-scrollbar-thumb:hover {
          background: #d1c8b6;
        }
      `}} />

      {/* Sidebar */}
      <div 
        className={`flex flex-col transition-all duration-300 border-r border-[#e8e3d9] ${sidebarOpen ? 'w-[260px]' : 'w-[80px]'}`}
        style={{ backgroundColor: '#f5f0e8' }}
      >
        <div className="p-6 flex items-center justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="bg-[#c2410c] text-white p-2 rounded-xl flex-shrink-0">
              <BookOpen size={20} />
            </div>
            {sidebarOpen && <span className="font-serif font-medium text-lg text-[#3d362e] whitespace-nowrap">TraderJournal</span>}
          </div>
        </div>

        <div className="flex-1 px-4 py-6 flex flex-col gap-2">
          {[
            { icon: <LayoutDashboard size={20} />, label: 'Dashboard', active: true },
            { icon: <LineChart size={20} />, label: 'Trades' },
            { icon: <Activity size={20} />, label: 'Behavior' },
            { icon: <Download size={20} />, label: 'Import' },
            { icon: <HeartPulse size={20} />, label: 'Source Health' },
            { icon: <Settings size={20} />, label: 'Settings' },
          ].map((item, i) => (
            <button 
              key={i}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${
                item.active 
                  ? 'bg-white shadow-sm text-[#c2410c] border border-[#e8e3d9]' 
                  : 'text-[#6b6358] hover:bg-[#eae4da]'
              }`}
            >
              <div className="flex-shrink-0">{item.icon}</div>
              {sidebarOpen && <span className="font-medium text-sm whitespace-nowrap">{item.label}</span>}
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-[#e8e3d9] flex flex-col gap-2">
          {sidebarOpen ? (
            <>
              <button className="flex items-center justify-between px-4 py-2 text-sm text-[#6b6358] hover:bg-[#eae4da] rounded-lg transition-colors">
                <span className="flex items-center gap-2"><Globe size={16} /> Language</span>
                <span className="text-xs font-medium">EN</span>
              </button>
              <button className="flex items-center justify-between px-4 py-2 text-sm text-[#6b6358] hover:bg-[#eae4da] rounded-lg transition-colors">
                <span className="flex items-center gap-2"><Moon size={16} /> Dark Mode</span>
              </button>
              <button className="flex items-center justify-between px-4 py-2 text-sm text-[#6b6358] hover:bg-[#eae4da] rounded-lg transition-colors">
                <span className="flex items-center gap-2"><PanelTop size={16} /> Top Bar Mode</span>
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <Globe size={20} className="text-[#6b6358]" />
              <Moon size={20} className="text-[#6b6358]" />
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-y-auto">
        <div className="max-w-[1200px] mx-auto w-full p-8 lg:p-12">
          
          <div className="mb-10">
            <h1 className="font-serif text-3xl text-[#3d362e] mb-2">Morning Reflection</h1>
            <p className="text-[#847b6e]">Your trading practice overview for May 2026.</p>
          </div>

          {/* Stat Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
            <div className="bg-white p-6 rounded-2xl border border-[#e8e3d9] shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                <Activity size={48} />
              </div>
              <p className="text-sm font-medium text-[#847b6e] mb-3 font-serif uppercase tracking-wider">Net PnL</p>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-serif text-[#dc2626]">-$12</span>
                <span className="text-sm text-[#847b6e] italic">losing</span>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#e8e3d9] shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                <Target size={48} />
              </div>
              <p className="text-sm font-medium text-[#847b6e] mb-3 font-serif uppercase tracking-wider">Win Rate</p>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-serif text-[#d97706]">0.3%</span>
                <span className="text-sm text-[#847b6e] italic">poor</span>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#e8e3d9] shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                <BrainCircuit size={48} />
              </div>
              <p className="text-sm font-medium text-[#847b6e] mb-3 font-serif uppercase tracking-wider">Behavior Score</p>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-serif text-[#d97706]">57</span>
                <span className="text-sm text-[#847b6e]">/100</span>
              </div>
              <div className="mt-3 inline-flex items-center px-2 py-1 rounded-md bg-[#fef3c7] text-[#92400e] text-xs font-medium">
                Mixed
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#e8e3d9] shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                <AlertTriangle size={48} />
              </div>
              <p className="text-sm font-medium text-[#847b6e] mb-3 font-serif uppercase tracking-wider">Discipline Signal</p>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-serif text-[#d97706]">Slipping</span>
              </div>
              <p className="mt-3 text-sm text-[#847b6e]">Take a moment to center.</p>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-10">
            
            {/* Calendar Section */}
            <div className="flex-1">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-[#e8e3d9] shadow-sm">
                  <button className="px-4 py-1.5 text-sm font-medium rounded-lg text-[#6b6358] hover:bg-[#faf8f4]">Year</button>
                  <button className="px-4 py-1.5 text-sm font-medium rounded-lg bg-[#c2410c] text-white shadow-sm">Month</button>
                </div>
                
                <div className="flex items-center gap-4">
                  <button className="p-2 text-[#6b6358] hover:text-[#3d362e] transition-colors"><ChevronLeft size={20} /></button>
                  <h2 className="font-serif text-xl font-medium text-[#3d362e]">May 2026</h2>
                  <button className="p-2 text-[#6b6358] hover:text-[#3d362e] transition-colors"><ChevronRight size={20} /></button>
                </div>

                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2 text-sm text-[#847b6e]">
                    <span>Avg 57</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#d97706]"></span>
                    <span>Mixed</span>
                  </div>
                  <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#e8e3d9] shadow-sm">
                    <button className="px-3 py-1 text-sm font-medium rounded-lg bg-[#e8e3d9] text-[#3d362e]">Behavior</button>
                    <button className="px-3 py-1 text-sm font-medium rounded-lg text-[#6b6358] hover:bg-[#faf8f4]">P&L</button>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#e8e3d9] shadow-sm p-8">
                <div className="grid grid-cols-7 gap-4 mb-4">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <div key={day} className="text-center font-serif text-sm font-medium text-[#847b6e] uppercase tracking-wider">{day}</div>
                  ))}
                </div>
                
                <div className="grid grid-cols-7 gap-4">
                  {/* Empty days for May 2026 starting on Friday */}
                  <div className="aspect-square"></div>
                  <div className="aspect-square"></div>
                  <div className="aspect-square"></div>
                  <div className="aspect-square"></div>
                  <div className="aspect-square"></div>
                  
                  {/* Day 1 */}
                  <div className="aspect-square relative group">
                    <div className="w-full h-full rounded-xl border border-[#fef3c7] bg-[#fffbeb] p-3 flex flex-col justify-between transition-transform group-hover:-translate-y-1 group-hover:shadow-md cursor-pointer">
                      <span className="font-serif text-[#d97706]">1</span>
                      <div className="text-right">
                        <span className="text-2xl font-serif text-[#d97706]">57</span>
                      </div>
                    </div>
                  </div>

                  {/* Day 2 */}
                  <div className="aspect-square relative group">
                    <div className="w-full h-full rounded-xl border border-[#fef3c7] bg-[#fffbeb] p-3 flex flex-col justify-between transition-transform group-hover:-translate-y-1 group-hover:shadow-md cursor-pointer">
                      <span className="font-serif text-[#d97706]">2</span>
                      <div className="text-right">
                        <span className="text-2xl font-serif text-[#d97706]">57</span>
                      </div>
                    </div>
                  </div>

                  {/* Day 3 (Today) */}
                  <div className="aspect-square relative group">
                    <div className="absolute inset-0 rounded-xl border-2 border-[#60a5fa] opacity-50"></div>
                    <div className="w-full h-full rounded-xl border border-[#e8e3d9] bg-[#faf8f4] p-3 flex flex-col justify-between cursor-pointer relative z-10">
                      <span className="font-serif text-[#3d362e] font-medium">3</span>
                    </div>
                  </div>

                  {/* Rest of the days (empty) */}
                  {Array.from({length: 28}).map((_, i) => (
                    <div key={i} className="aspect-square relative group">
                      <div className="w-full h-full rounded-xl border border-dashed border-[#e8e3d9] hover:border-[#d1c8b6] bg-transparent p-3 flex flex-col justify-between transition-colors cursor-pointer">
                        <span className="font-serif text-[#b5aa9d]">{i + 4}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* AI Coach Insights */}
            <div className="w-full lg:w-[320px] flex flex-col gap-6">
              <div className="flex items-center gap-3 mb-2">
                <Sparkles className="text-[#c2410c]" size={24} />
                <h3 className="font-serif text-xl text-[#3d362e]">Advisor Notes</h3>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#e8e3d9] shadow-sm relative overflow-hidden group hover:border-[#fcd34d] transition-colors cursor-pointer">
                <div className="w-1.5 h-full bg-[#f59e0b] absolute left-0 top-0"></div>
                <div className="flex items-start gap-3 mb-2">
                  <AlertTriangle size={18} className="text-[#f59e0b] mt-0.5" />
                  <h4 className="font-serif font-medium text-[#3d362e] leading-snug">Post-win position escalation</h4>
                </div>
                <p className="text-sm text-[#6b6358] ml-7">You tend to increase risk too quickly after a winning streak. Consider maintaining your base sizing.</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#e8e3d9] shadow-sm relative overflow-hidden group hover:border-[#fcd34d] transition-colors cursor-pointer">
                <div className="w-1.5 h-full bg-[#f59e0b] absolute left-0 top-0"></div>
                <div className="flex items-start gap-3 mb-2">
                  <AlertTriangle size={18} className="text-[#f59e0b] mt-0.5" />
                  <h4 className="font-serif font-medium text-[#3d362e] leading-snug">Fees are a meaningful drag</h4>
                </div>
                <p className="text-sm text-[#6b6358] ml-7">Over-trading this week has resulted in higher than average fee expenditure.</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#e8e3d9] shadow-sm relative overflow-hidden group hover:border-[#67e8f9] transition-colors cursor-pointer">
                <div className="w-1.5 h-full bg-[#06b6d4] absolute left-0 top-0"></div>
                <div className="flex items-start gap-3 mb-2">
                  <ArrowUpRight size={18} className="text-[#06b6d4] mt-0.5" />
                  <h4 className="font-serif font-medium text-[#3d362e] leading-snug">You perform better on active days</h4>
                </div>
                <p className="text-sm text-[#6b6358] ml-7">Your behavior score improves when you actively log your emotional state.</p>
              </div>

            </div>
            
          </div>

        </div>
      </div>
    </div>
  );
}
