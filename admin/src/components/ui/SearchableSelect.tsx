import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, X, Plus } from 'lucide-react';

interface Option {
    value: string;
    label: string;
}

interface SearchableSelectProps {
    options: Option[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    className?: string;
    size?: 'sm' | 'md';
    onCreateClick?: () => void;
    createLabel?: string;
}

export default function SearchableSelect({
    options,
    value,
    onChange,
    placeholder = 'Select option...',
    className = '',
    size = 'md',
    onCreateClick,
    createLabel
}: SearchableSelectProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [focusedIndex, setFocusedIndex] = useState(-1);
    const containerRef = useRef<HTMLDivElement>(null);
    const optionsContainerRef = useRef<HTMLDivElement>(null);

    // Find the currently selected option to show its label
    const selectedOption = options.find(opt => opt.value === value);

    // Filter options based on search query
    const filteredOptions = options.filter(opt =>
        opt.label.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Reset focused index when query or open state changes
    useEffect(() => {
        if (isOpen) {
            setFocusedIndex(filteredOptions.length > 0 ? 0 : -1);
        } else {
            setFocusedIndex(-1);
        }
    }, [isOpen, searchQuery, filteredOptions.length]);

    // Close dropdown on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Reset search query when dropdown closes
    useEffect(() => {
        if (!isOpen) {
            setSearchQuery('');
        }
    }, [isOpen]);

    // Handle arrow keys and enter selection
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (!isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
                setIsOpen(true);
                e.preventDefault();
            }
            return;
        }

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (filteredOptions.length > 0) {
                setFocusedIndex(prev => (prev + 1) % filteredOptions.length);
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (filteredOptions.length > 0) {
                setFocusedIndex(prev => (prev - 1 + filteredOptions.length) % filteredOptions.length);
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (focusedIndex >= 0 && focusedIndex < filteredOptions.length) {
                onChange(filteredOptions[focusedIndex].value);
                setIsOpen(false);
            }
        } else if (e.key === 'Escape') {
            setIsOpen(false);
        }
    };

    // Auto-scroll to focused option
    useEffect(() => {
        if (focusedIndex >= 0 && optionsContainerRef.current) {
            const container = optionsContainerRef.current;
            const focusedElement = container.children[focusedIndex + (onCreateClick ? 1 : 0)] as HTMLElement;
            if (focusedElement) {
                const containerTop = container.scrollTop;
                const containerBottom = containerTop + container.clientHeight;
                const elemTop = focusedElement.offsetTop;
                const elemBottom = elemTop + focusedElement.clientHeight;

                if (elemTop < containerTop) {
                    container.scrollTop = elemTop;
                } else if (elemBottom > containerBottom) {
                    container.scrollTop = elemBottom - container.clientHeight;
                }
            }
        }
    }, [focusedIndex, onCreateClick]);

    return (
        <div 
            ref={containerRef} 
            className={`relative w-full ${className}`}
            onKeyDown={handleKeyDown}
        >
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={size === 'sm'
                    ? "w-full bg-surface border border-border-subtle rounded-lg py-1.5 px-3 text-text-main text-[10px] flex items-center justify-between hover:border-primary/50 focus:ring-1 focus:ring-primary outline-none transition-all cursor-pointer"
                    : "w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-sm flex items-center justify-between hover:border-primary/50 focus:ring-1 focus:ring-primary outline-none transition-all cursor-pointer"
                }
            >
                <span className={selectedOption ? 'text-text-main' : 'text-text-muted/50'}>
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-text-muted transition-transform duration-200 ${isOpen ? 'rotate-180 text-primary' : ''}`} />
            </button>

            {isOpen && (
                <div className="absolute z-[110] w-full mt-2 bg-surface border border-border-subtle rounded-xl shadow-2xl p-2 space-y-2 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="relative flex items-center">
                        <Search className="absolute left-3 w-4 h-4 text-text-muted/60" />
                        <input
                            type="text"
                            placeholder="Type to search..."
                            className="w-full bg-surface-lighter border border-border-subtle rounded-lg py-2 pl-9 pr-8 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            autoFocus
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                className="absolute right-2.5 p-1 text-text-muted hover:text-text-main"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    <div 
                        ref={optionsContainerRef}
                        className="max-h-60 overflow-y-auto pr-1 thin-scrollbar space-y-0.5"
                    >
                        {onCreateClick && (
                            <button
                                type="button"
                                onClick={() => {
                                    onCreateClick();
                                    setIsOpen(false);
                                }}
                                className="w-full text-left py-2 px-3 rounded-lg text-xs transition-colors cursor-pointer text-primary hover:bg-primary/10 font-bold border border-dashed border-primary/30 flex items-center justify-center gap-1.5 mb-1"
                            >
                                <Plus size={14} />
                                {createLabel || 'Create New'}
                            </button>
                        )}

                        {filteredOptions.length > 0 ? (
                            filteredOptions.map((opt, idx) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                        onChange(opt.value);
                                        setIsOpen(false);
                                    }}
                                    className={`w-full text-left py-2 px-3 rounded-lg text-xs transition-colors cursor-pointer ${
                                        opt.value === value
                                            ? 'bg-primary text-black font-black'
                                            : idx === focusedIndex
                                                ? 'bg-surface-lighter text-primary font-bold'
                                                : 'text-text-main hover:bg-surface-lighter'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))
                        ) : (
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest text-center py-4">
                                No options found
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
