import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageCircle, Video, ShieldCheck, ArrowRight } from 'lucide-react';

const HEADLINE = 'Stay connected with your communities';
const CELL_SIZE = 44;

export default function LandingPage() {
  const navigate = useNavigate();
  const gridRef = useRef(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    let cells = [];

    function buildCells() {
      grid.innerHTML = '';
      cells = [];
      const cols = Math.ceil(grid.clientWidth / CELL_SIZE) + 1;
      const rows = Math.ceil(grid.clientHeight / CELL_SIZE) + 1;
      for (let i = 0; i < cols * rows; i++) {
        const cell = document.createElement('div');
        cell.style.borderRadius = '2px';
        cell.style.background = 'rgba(255,255,255,0.05)';
        cell.style.transition = 'background 1s ease';
        grid.appendChild(cell);
        cells.push(cell);
      }
    }

    buildCells();
    const resizeObserver = new ResizeObserver(buildCells);
    resizeObserver.observe(grid);

    const interval = setInterval(() => {
      if (!cells.length) return;
      const idx = Math.floor(Math.random() * cells.length);
      cells[idx].style.background = 'rgba(255,255,255,0.2)';
      setTimeout(() => {
        if (cells[idx]) cells[idx].style.background = 'rgba(255,255,255,0.05)';
      }, 900);
    }, 180);

    return () => {
      clearInterval(interval);
      resizeObserver.disconnect();
      grid.innerHTML = '';
    };
  }, []);

  const words = HEADLINE.split(' ');

  return (
    <div className="min-h-screen font-body" style={{ background: '#14112A' }}>
      <nav className="px-8 py-5">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <span
            className="font-display text-2xl font-semibold"
            style={{
              background: 'linear-gradient(90deg, #AFA9EC, #ED93B1)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            Relay
          </span>
          <button
            onClick={() => navigate('/login')}
            className="btn btn-sm border-none gap-1.5 group"
            style={{ background: 'rgba(255,255,255,0.12)', color: 'white', border: '1px solid rgba(255,255,255,0.25)' }}
          >
            Get started
            <ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>
        </div>
      </nav>

      <div
        className="relative overflow-hidden flex items-center"
        style={{
          background: 'linear-gradient(135deg, #3C3489 0%, #72243E 55%, #1A1730 100%)',
          minHeight: 'calc(100vh - 76px)',
        }}
      >
        <div
          ref={gridRef}
          className="absolute inset-0 grid gap-[3px] p-[3px]"
          style={{
            gridTemplateColumns: `repeat(auto-fill, ${CELL_SIZE}px)`,
            gridTemplateRows: `repeat(auto-fill, ${CELL_SIZE}px)`,
            gridAutoRows: `${CELL_SIZE}px`,
            gridAutoColumns: `${CELL_SIZE}px`,
          }}
        />
        <div className="relative z-10 px-8 py-16 text-center w-full">
          <h1
            className="font-display text-5xl md:text-6xl lg:text-7xl font-semibold max-w-lg md:max-w-2xl lg:max-w-3xl mx-auto mb-5"
            style={{ color: 'white' }}
          >
            {words.map((w, i) => (
              <span
                key={i}
                className="inline-block opacity-0"
                style={{ animation: 'wordIn 0.5s ease forwards', animationDelay: `${i * 0.08}s`, marginRight: '0.3em' }}
              >
                {w}
              </span>
            ))}
          </h1>
          <p
            className="text-base md:text-lg max-w-sm md:max-w-lg mx-auto mb-8 opacity-0"
            style={{ color: 'rgba(255,255,255,0.75)', animation: 'fadeUp 0.6s ease forwards', animationDelay: '1.1s' }}
          >
            Text channels, voice and video calls, and role-based permissions, all in one place.
          </p>
          <button
            onClick={() => navigate('/login')}
            className="btn border-none gap-2 opacity-0 group"
            style={{
              background: 'white',
              color: '#26215C',
              padding: '16px 40px',
              height: 'auto',
              fontSize: '18px',
              animation: 'fadeUp 0.6s ease forwards',
              animationDelay: '1.4s',
            }}
          >
            Get started
            <ArrowRight size={20} className="transition-transform duration-200 group-hover:translate-x-1" />
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-6 px-8 py-16 max-w-5xl mx-auto">
        <div className="rounded-xl p-6 md:p-8 text-center" style={{ background: '#1C1838', borderTop: '3px solid #7F77DD' }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(127,119,221,0.18)' }}>
            <MessageCircle size={22} color="#AFA9EC" />
          </div>
          <p className="font-medium text-base mb-1" style={{ color: 'white' }}>Text channels</p>
          <p className="text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>Organized conversations by topic</p>
        </div>
        <div className="rounded-xl p-6 md:p-8 text-center" style={{ background: '#1C1838', borderTop: '3px solid #D4537E' }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(212,83,126,0.18)' }}>
            <Video size={22} color="#ED93B1" />
          </div>
          <p className="font-medium text-base mb-1" style={{ color: 'white' }}>Voice &amp; video calls</p>
          <p className="text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>Live calls with anyone in a channel</p>
        </div>
        <div className="rounded-xl p-6 md:p-8 text-center" style={{ background: '#1C1838', borderTop: '3px solid #534AB7' }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(83,74,183,0.18)' }}>
            <ShieldCheck size={22} color="#CECBF6" />
          </div>
          <p className="font-medium text-base mb-1" style={{ color: 'white' }}>Role-based permissions</p>
          <p className="text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>Owners, admins, moderators, and members</p>
        </div>
      </div>

      <p className="text-center pb-10 text-sm font-medium" style={{ color: 'rgba(255,255,255,0.6)' }}>
        © 2026 Relay. All rights reserved.
      </p>
    </div>
  );
}