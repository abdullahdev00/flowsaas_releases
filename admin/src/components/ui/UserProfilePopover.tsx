import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { User, Shield, Calendar, Mail, Loader2, Store } from 'lucide-react';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface UserProfilePopoverProps {
    userId?: string;
    fallbackName?: string;
    children: React.ReactNode;
}

export default function UserProfilePopover({ userId, fallbackName, children }: UserProfilePopoverProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [userData, setUserData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [coords, setCoords] = useState({ top: 0, left: 0 });
    
    const showTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const portalRef = useRef<HTMLDivElement>(null);

    const updatePosition = () => {
        if (popoverRef.current && isOpen) {
            const rect = popoverRef.current.getBoundingClientRect();
            
            // Default position (below center)
            let left = rect.left + (rect.width / 2);
            let top = rect.bottom + 8;
            
            // Basic screen bounds logic for 256px wide element
            if (left + 128 > window.innerWidth - 16) {
                left = window.innerWidth - 144;
            }
            if (left - 128 < 16) {
                left = 144;
            }
            
            // Check vertical bounds (assuming max ~280px height of popover)
            if (top + 280 > window.innerHeight) {
                top = rect.top - 288; // Place above
            }
            
            setCoords({ top, left });
        }
    };

    const handleMouseEnter = () => {
        if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
        
        if (!isOpen) {
            showTimeoutRef.current = setTimeout(() => {
                setIsOpen(true);
                if (userId && !userData && !isLoading) {
                    fetchUserData(userId);
                }
            }, 1000); // 1-second delay for hover
        }
    };

    const handleMouseLeave = () => {
        if (showTimeoutRef.current) clearTimeout(showTimeoutRef.current);
        
        hideTimeoutRef.current = setTimeout(() => {
            setIsOpen(false);
        }, 300); // Small delay to allow moving mouse into popover
    };

    const handleClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (showTimeoutRef.current) clearTimeout(showTimeoutRef.current);
        
        if (!isOpen) {
            setIsOpen(true);
            if (userId && !userData && !isLoading) {
                fetchUserData(userId);
            }
        } else {
            setIsOpen(false);
        }
    };

    const fetchUserData = async (uid: string) => {
        setIsLoading(true);
        try {
            // Check local server store state
            const { isLocalFirst, localServerIp, isServerOnline, isMongoLocalEnabled, mongoIp, isMongoOnline } = useLocalServerStore.getState();
            const isAnyLocalMode = isLocalFirst || isMongoLocalEnabled;
            const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
            const isAnyOnline = isMongoLocalEnabled ? isMongoOnline : isServerOnline;

            if (isAnyLocalMode && isAnyOnline) {
                try {
                    // Try fetch by ID/email first
                    const res = await fetch(`http://${activeIp}:3001/api/admins/${uid}`);
                    if (res.ok) {
                        const json = await res.json();
                        if (json.success && json.data) {
                            setUserData(json.data);
                            setIsLoading(false);
                            return;
                        }
                    }
                } catch (err) {
                    console.error("Local user lookup by ID failed:", err);
                }

                // If not found by exact ID, fallback search by name in all admins
                if (fallbackName) {
                    try {
                        const res = await fetch(`http://${activeIp}:3001/api/admins`);
                        if (res.ok) {
                            const json = await res.json();
                            if (json.success && Array.isArray(json.data)) {
                                const foundUser = json.data.find((admin: any) => 
                                    admin.displayName === fallbackName || 
                                    admin.name === fallbackName ||
                                    admin.email === fallbackName ||
                                    admin.email?.split('@')[0] === fallbackName
                                );
                                if (foundUser) {
                                    setUserData(foundUser);
                                    setIsLoading(false);
                                    return;
                                }
                            }
                        }
                    } catch (err) {
                        console.error("Local user fallback lookup failed:", err);
                    }
                }
                
                // If not found locally but in local first mode, fallback to basic info
                setUserData({ notFound: true, name: fallbackName || 'Unknown User' });
                setIsLoading(false);
                return;
            }

            // --- Cloud Fallback ---
            // 1. First try by exact document ID (uid might match if they used email)
            const userDoc = await getDoc(doc(db, 'admins', uid));
            if (userDoc.exists()) {
                setUserData(userDoc.data());
                setIsLoading(false);
                return;
            }
            
            // 2. Admins are typically keyed by email, but history logs store auth UID.
            // We can search by displayName if we have a fallbackName
            if (fallbackName) {
                // We'll fetch all admins to find a match (the collection is very small)
                const { collection, getDocs } = await import('firebase/firestore');
                const adminSnap = await getDocs(collection(db, 'admins'));
                
                let foundUser = null;
                adminSnap.forEach(doc => {
                    const data = doc.data();
                    if (
                        data.displayName === fallbackName || 
                        data.name === fallbackName ||
                        data.email === fallbackName ||
                        data.email?.split('@')[0] === fallbackName
                    ) {
                        foundUser = data;
                    }
                });
                
                if (foundUser) {
                    setUserData(foundUser);
                    setIsLoading(false);
                    return;
                }
            }
            
            setUserData({ notFound: true, name: fallbackName || 'Unknown User' });
        } catch (error) {
            console.error("Error fetching user data:", error);
            setUserData({ error: true, name: fallbackName || 'Unknown User' });
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen) {
            updatePosition();
            window.addEventListener('scroll', updatePosition, true);
            window.addEventListener('resize', updatePosition);
        }
        return () => {
            window.removeEventListener('scroll', updatePosition, true);
            window.removeEventListener('resize', updatePosition);
        };
    }, [isOpen]);

    // Close on outside click
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            // If click is inside trigger or inside portal, do nothing
            if (popoverRef.current?.contains(event.target as Node)) return;
            if (portalRef.current?.contains(event.target as Node)) return;
            
            setIsOpen(false);
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    return (
        <div className="relative inline-block" ref={popoverRef}>
            <div 
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
                onClick={handleClick}
                className="cursor-pointer inline-flex items-center"
            >
                {children}
            </div>

            {isOpen && createPortal(
                <div 
                    ref={portalRef}
                    onMouseEnter={handleMouseEnter}
                    onMouseLeave={handleMouseLeave}
                    className="fixed z-[99999] w-64 bg-surface border border-border-subtle rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                    style={{ 
                        top: `${coords.top}px`, 
                        left: `${coords.left}px`,
                        transform: 'translateX(-50%)'
                    }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="p-4 bg-surface-light border-b border-border-subtle flex flex-col items-center justify-center text-center">
                        <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center text-primary mb-3 shadow-[0_0_15px_rgba(var(--primary),0.1)]">
                            <User size={28} />
                        </div>
                        <h3 className="text-sm font-black text-text-main uppercase tracking-wider truncate w-full">
                            {userData?.displayName || userData?.name || fallbackName || 'Unknown User'}
                        </h3>
                        {userData?.role && (
                            <span className="text-[10px] font-bold text-primary uppercase tracking-widest mt-1 px-2 py-0.5 rounded-full border border-primary/20 bg-primary/5">
                                {userData.role}
                            </span>
                        )}
                    </div>
                    
                    <div className="p-4 flex flex-col gap-3">
                        {isLoading ? (
                            <div className="flex items-center justify-center py-4">
                                <Loader2 size={20} className="text-primary animate-spin" />
                            </div>
                        ) : userData ? (
                            <>
                                {userData.email && (
                                    <div className="flex items-start gap-2 text-text-muted">
                                        <Mail size={14} className="mt-0.5 shrink-0 opacity-60" />
                                        <div className="flex flex-col overflow-hidden min-w-0 flex-1">
                                            <span className="text-[9px] font-bold uppercase tracking-widest opacity-50">Email</span>
                                            <span className="text-xs font-medium truncate" title={userData.email}>{userData.email}</span>
                                        </div>
                                    </div>
                                )}
                                
                                {userData.permissions && userData.permissions.length > 0 && (
                                    <div className="flex items-start gap-2 text-text-muted">
                                        <Shield size={14} className="mt-0.5 shrink-0 opacity-60" />
                                        <div className="flex flex-col">
                                            <span className="text-[9px] font-bold uppercase tracking-widest opacity-50">Access Level</span>
                                            <span className="text-xs font-medium capitalize">{userData.permissions.length} modules</span>
                                        </div>
                                    </div>
                                )}

                                {userData.branchAccess && userData.branchAccess.length > 0 && (
                                    <div className="flex items-start gap-2 text-text-muted">
                                        <Store size={14} className="mt-0.5 shrink-0 opacity-60" />
                                        <div className="flex flex-col">
                                            <span className="text-[9px] font-bold uppercase tracking-widest opacity-50">Branches</span>
                                            <span className="text-xs font-medium capitalize">
                                                {userData.branchAccess.includes('all') ? 'Global Access' : `${userData.branchAccess.length} Assigned`}
                                            </span>
                                        </div>
                                    </div>
                                )}

                                {userData.createdAt && (
                                    <div className="flex items-start gap-2 text-text-muted">
                                        <Calendar size={14} className="mt-0.5 shrink-0 opacity-60" />
                                        <div className="flex flex-col">
                                            <span className="text-[9px] font-bold uppercase tracking-widest opacity-50">Joined</span>
                                            <span className="text-xs font-medium">
                                                {new Date(userData.createdAt?.seconds * 1000 || userData.createdAt).toLocaleDateString()}
                                            </span>
                                        </div>
                                    </div>
                                )}

                                {(userData.notFound || userData.error) && (
                                    <div className="text-center text-xs text-text-muted italic py-2">
                                        No extended profile details available.
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="text-center text-xs text-text-muted italic py-2">
                                No profile data.
                            </div>
                        )}
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
