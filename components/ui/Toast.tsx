import React, { useEffect, useEffectEvent } from 'react';
import { Check, AlertCircle, X } from 'lucide-react';
import { createPortal } from 'react-dom';

export type ToastType = 'success' | 'error' | 'info';

interface ToastProps {
    message: string;
    type?: ToastType;
    isVisible: boolean;
    onClose: () => void;
    duration?: number;
    appearance?: 'fitness';
    revision?: number;
}

export const Toast: React.FC<ToastProps> = ({
    message,
    type = 'success',
    isVisible,
    onClose,
    duration = 3000,
    appearance,
    revision
}) => {
    const dismiss = useEffectEvent(onClose);
    useEffect(() => {
        if (isVisible) {
            const timer = setTimeout(() => {
                dismiss();
            }, duration);
            return () => clearTimeout(timer);
        }
    }, [isVisible, duration, message, revision]);

    const bgColors = {
        success: 'bg-emerald-500',
        error: 'bg-rose-500',
        info: 'bg-blue-500'
    };

    const icons = {
        success: <Check size={20} className="text-white" />,
        error: <AlertCircle size={20} className="text-white" />,
        info: <AlertCircle size={20} className="text-white" />
    };

    if (appearance === 'fitness') {
        return <div className="notification-toast fitness-toast" hidden={!isVisible} inert={!isVisible}>
            <div className="row" role="status">{icons[type]}{message}</div>
            <button type="button" onClick={onClose} aria-label="Bildirimi kapat"><X size={16} /></button>
        </div>;
    }

    const content = (
        <div className="notification-toast fixed top-24 right-4 z-[9999]" hidden={!isVisible} inert={!isVisible}>
            <div className={`${bgColors[type]} text-white px-6 py-4 rounded-xl shadow-xl flex items-center gap-3 min-w-[300px] border border-white/10`}>
                <div className="p-1 bg-white/20 rounded-full">
                    {icons[type]}
                </div>
                <p className="font-medium flex-1" role={type === 'error' ? 'alert' : 'status'}>{message}</p>
                <button type="button" onClick={onClose} aria-label="Bildirimi kapat" className="text-white/70 hover:text-white transition-colors">
                    <X size={18} />
                </button>
            </div>
        </div>
    );

    return createPortal(content, document.body);
};
