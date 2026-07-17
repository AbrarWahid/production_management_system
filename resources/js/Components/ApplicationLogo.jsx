import { Boxes } from 'lucide-react';

export default function ApplicationLogo(props) {
    return (
        <div className={`flex items-center gap-2 ${props.className}`}>
            <div className="bg-primary p-1.5 rounded-lg">
                <Boxes className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-xl tracking-tight text-slate-900">Polman</span>
        </div>
    );
}
