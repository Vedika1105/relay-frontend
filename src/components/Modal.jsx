import { X } from 'lucide-react';

export default function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4">
      <div className="card bg-base-200 border border-base-300 w-full max-w-sm">
        <div className="card-body p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-semibold">{title}</h3>
            <button onClick={onClose} className="btn btn-ghost btn-sm btn-circle">
              <X size={16} />
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}