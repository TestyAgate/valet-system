import { useState, useMemo, useEffect, useRef } from 'react';
import {
    Car, Crown, Zap, Droplets, Building2, Navigation, Ban,
    Plus, X, Layers, Trash2, Sparkles, Check, RotateCw,
    Copy, ZoomIn, ZoomOut, ArrowRight, ArrowLeftRight, Minus,
    MousePointer2
} from 'lucide-react';
import { getZonePrefix } from '../../config/valetConfig';

const CANVAS_W = 1080;
const CANVAS_H = 640;
const SNAP = 10;

const PARKABLE_TYPES = new Set(['spot', 'vip', 'ev']);

const ITEM_SIZES = {
    spot: { w: 48, h: 84 },
    vip: { w: 48, h: 84 },
    ev: { w: 48, h: 84 },
    arrow_twoway: { w: 96, h: 38 },
    arrow_oneway: { w: 72, h: 28 },
    lane_line: { w: 120, h: 10 },
    entrance: { w: 86, h: 42 },
    exit: { w: 86, h: 42 },
    lobby: { w: 96, h: 72 },
    wash: { w: 96, h: 72 },
    pillar: { w: 42, h: 42 }
};

const TOOLS = [
    { id: 'select', label: 'Select / Drag', color: '#8b5cf6', icon: MousePointer2 },
    { id: 'spot', label: 'Standard Bay', color: '#10b981', icon: Car },
    { id: 'row_4', label: 'Row (4 Bays)', color: '#059669', icon: Plus },
    { id: 'vip', label: 'VIP Bay', color: '#f59e0b', icon: Crown },
    { id: 'ev', label: 'EV Bay', color: '#0ea5e9', icon: Zap },
    { id: 'arrow_twoway', label: '2-Way Lane', color: '#94a3b8', icon: ArrowLeftRight },
    { id: 'arrow_oneway', label: '1-Way Arrow', color: '#cbd5e1', icon: ArrowRight },
    { id: 'lane_line', label: 'Lane Line', color: '#64748b', icon: Minus },
    { id: 'entrance', label: 'Entrance', color: '#22c55e', icon: Navigation },
    { id: 'exit', label: 'Exit', color: '#ef4444', icon: Navigation },
    { id: 'lobby', label: 'Lobby / Lift', color: '#a855f7', icon: Building2 },
    { id: 'wash', label: 'Wash Bay', color: '#0284c7', icon: Droplets },
    { id: 'pillar', label: 'Pillar / Wall', color: '#475569', icon: Ban }
];

const mkEl = (id, type, x, y, rot = 0, label = '') => ({ id, type, x, y, rot, label });

function buildGrandHotelTemplate() {
    const els = [];
    let n = 1;
    const uid = () => `el_${Date.now()}_${n++}`;

    // Top-left Elevator & Top-right Wash Bay
    els.push(mkEl(uid(), 'lobby', 76, 68, 0, 'ELEVATOR'));
    els.push(mkEl(uid(), 'wash', 996, 68, 0, 'WASH BAY'));

    // Top Wall Vertical Stalls (open at bottom facing upper aisle)
    const topXs = [160, 216, 272, 328, 384, 440, 496, 552, 608, 664, 720, 776, 832, 888];
    topXs.forEach((x, i) => {
        if (i < 2) els.push(mkEl(uid(), 'vip', x, 68, 0, `VIP-${i + 1}`));
        else if (i >= 12) els.push(mkEl(uid(), 'ev', x, 68, 0, `EV-${i - 11}`));
        else els.push(mkEl(uid(), 'spot', x, 68, 0, `B1-${i - 1}`));
    });

    // Left Wall Horizontal Stalls (rot 90, open to right aisle)
    [210, 266, 322, 378, 434].forEach((y, i) => {
        els.push(mkEl(uid(), 'spot', 74, y, 90, `L-${i + 1}`));
    });

    // Right Wall Horizontal Stalls (rot 270, open to left aisle)
    [210, 266, 322, 378, 434].forEach((y, i) => {
        els.push(mkEl(uid(), 'spot', 1006, y, 270, `R-${i + 1}`));
    });

    // Center Double-Sided Island — Left Block (top row rot 180 facing up, bottom row rot 0 facing down)
    [244, 300, 356, 412, 468].forEach((x, i) => {
        els.push(mkEl(uid(), 'spot', x, 236, 180, `C-${i + 1}`));
        els.push(mkEl(uid(), 'spot', x, 326, 0, `C-${i + 6}`));
    });

    // Center Island Structural Pillars
    els.push(mkEl(uid(), 'pillar', 540, 236, 0, ''));
    els.push(mkEl(uid(), 'pillar', 540, 326, 0, ''));

    // Center Double-Sided Island — Right Block (includes VIP Gold bays like the iPad blueprint)
    [612, 668, 724, 780, 836].forEach((x, i) => {
        const isVip = i >= 3;
        els.push(mkEl(uid(), isVip ? 'vip' : 'spot', x, 236, 180, isVip ? `VIP-${i}` : `D-${i + 1}`));
        els.push(mkEl(uid(), isVip ? 'vip' : 'spot', x, 326, 0, isVip ? `VIP-${i + 2}` : `D-${i + 4}`));
    });

    // Bottom Wall Vertical Stalls (rot 180, open at top) + Valet Desk + Entry/Exit Ramps
    els.push(mkEl(uid(), 'lobby', 76, 562, 0, 'VALET DESK'));
    [160, 216, 272, 328, 384].forEach((x, i) => {
        els.push(mkEl(uid(), 'spot', x, 562, 180, `B1-${i + 11}`));
    });
    els.push(mkEl(uid(), 'entrance', 485, 574, 0, 'RAMP IN'));
    els.push(mkEl(uid(), 'exit', 595, 574, 0, 'RAMP OUT'));
    [696, 752, 808, 864].forEach((x, i) => {
        els.push(mkEl(uid(), 'spot', x, 562, 180, `B1-${i + 16}`));
    });
    els.push(mkEl(uid(), 'ev', 950, 562, 180, 'EV-3'));
    els.push(mkEl(uid(), 'ev', 1006, 562, 180, 'EV-4'));

    // Crisp Asphalt Road Markings & Opposing 2-Way / 1-Way Arrows
    els.push(mkEl(uid(), 'arrow_twoway', 310, 152, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 540, 152, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 770, 152, 0, ''));

    els.push(mkEl(uid(), 'arrow_twoway', 310, 444, 0, ''));
    els.push(mkEl(uid(), 'arrow_oneway', 540, 444, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 770, 444, 0, ''));

    // Vertical side aisle arrows
    els.push(mkEl(uid(), 'arrow_twoway', 162, 282, 90, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 918, 282, 90, ''));

    return els;
}

function buildRestaurantTemplate() {
    const els = [];
    let n = 1;
    const uid = () => `el_${Date.now()}_${n++}`;

    els.push(mkEl(uid(), 'lobby', 100, 74, 0, 'HOST STAND'));
    els.push(mkEl(uid(), 'vip', 220, 74, 0, 'VIP-1'));
    els.push(mkEl(uid(), 'vip', 280, 74, 0, 'VIP-2'));
    els.push(mkEl(uid(), 'vip', 340, 74, 0, 'VIP-3'));
    els.push(mkEl(uid(), 'ev', 420, 74, 0, 'EV-1'));
    els.push(mkEl(uid(), 'ev', 480, 74, 0, 'EV-2'));
    [560, 620, 680, 740, 800, 860, 920].forEach((x, i) => {
        els.push(mkEl(uid(), 'spot', x, 74, 0, `A-${i + 1}`));
    });
    els.push(mkEl(uid(), 'wash', 1004, 74, 0, 'WASH'));

    // Main Two-Way Driveway
    els.push(mkEl(uid(), 'entrance', 90, 190, 0, 'DRIVE IN'));
    els.push(mkEl(uid(), 'arrow_twoway', 300, 190, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 540, 190, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 780, 190, 0, ''));
    els.push(mkEl(uid(), 'exit', 990, 190, 0, 'DRIVE OUT'));

    // Lower Double-Sided Rows
    [160, 220, 280, 340, 400, 460, 520, 580, 640, 700, 760, 820, 880, 940].forEach((x, i) => {
        els.push(mkEl(uid(), 'spot', x, 310, 180, `B-${i + 1}`));
        els.push(mkEl(uid(), 'spot', x, 540, 180, `C-${i + 1}`));
    });
    els.push(mkEl(uid(), 'arrow_twoway', 300, 425, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 540, 425, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 780, 425, 0, ''));

    return els;
}

function buildResortTemplate() {
    const els = [];
    let n = 1;
    const uid = () => `el_${Date.now()}_${n++}`;

    els.push(mkEl(uid(), 'lobby', 120, 80, 0, 'MAIN LOBBY'));
    els.push(mkEl(uid(), 'lobby', 240, 80, 0, 'CONCIERGE'));
    [360, 420, 480, 540, 600].forEach((x, i) => {
        els.push(mkEl(uid(), 'vip', x, 80, 0, `VIP-${i + 1}`));
    });
    [680, 740, 800, 860].forEach((x, i) => {
        els.push(mkEl(uid(), 'ev', x, 80, 0, `EV-${i + 1}`));
    });
    els.push(mkEl(uid(), 'wash', 980, 80, 0, 'DETAIL BAY'));

    els.push(mkEl(uid(), 'entrance', 90, 210, 0, 'ARRIVAL'));
    els.push(mkEl(uid(), 'arrow_oneway', 320, 210, 0, ''));
    els.push(mkEl(uid(), 'arrow_oneway', 540, 210, 0, ''));
    els.push(mkEl(uid(), 'arrow_oneway', 760, 210, 0, ''));
    els.push(mkEl(uid(), 'exit', 990, 210, 0, 'DEPARTURE'));

    [180, 240, 300, 360, 420, 480, 600, 660, 720, 780, 840, 900].forEach((x, i) => {
        els.push(mkEl(uid(), 'spot', x, 340, 180, `R-${i + 1}`));
        els.push(mkEl(uid(), 'spot', x, 540, 180, `R-${i + 13}`));
    });
    els.push(mkEl(uid(), 'arrow_twoway', 330, 440, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 750, 440, 0, ''));

    return els;
}

const TEMPLATES = {
    grand_hotel: { label: 'Grand Hotel B1 (CAD)', build: buildGrandHotelTemplate },
    restaurant: { label: 'Fine Dining Lot', build: buildRestaurantTemplate },
    resort: { label: 'Resort Porte-Cochère', build: buildResortTemplate }
};

function convertLegacyToElements(section) {
    if (Array.isArray(section?.elements) && section.elements.length > 0) {
        return section.elements;
    }
    const existingSpots = Array.isArray(section?.spots) ? section.spots : [];
    if (existingSpots.length === 0) return buildGrandHotelTemplate();

    const els = [];
    let idx = 1;
    const uid = () => `legacy_${idx++}`;
    const perRow = 12;

    existingSpots.slice(0, perRow).forEach((lbl, i) => {
        els.push(mkEl(uid(), 'spot', 140 + i * 72, 90, 0, String(lbl)));
    });
    els.push(mkEl(uid(), 'entrance', 90, 210, 0, 'IN'));
    els.push(mkEl(uid(), 'arrow_twoway', 340, 210, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 540, 210, 0, ''));
    els.push(mkEl(uid(), 'arrow_twoway', 740, 210, 0, ''));
    els.push(mkEl(uid(), 'exit', 990, 210, 0, 'OUT'));

    existingSpots.slice(perRow).forEach((lbl, i) => {
        const row = Math.floor(i / perRow);
        const col = i % perRow;
        els.push(mkEl(uid(), 'spot', 140 + col * 72, 330 + row * 120, 180, String(lbl)));
    });

    return els;
}

function syncSpotsFromElements(elements) {
    return (elements || [])
        .filter((el) => el && PARKABLE_TYPES.has(el.type) && el.label)
        .map((el) => String(el.label).trim());
}

function getNextLabel(elements, zoneName, bayType) {
    const existing = new Set(syncSpotsFromElements(elements));
    let prefix = 'P';
    if (bayType === 'vip') prefix = 'VIP';
    else if (bayType === 'ev') prefix = 'EV';
    else {
        const raw = String(getZonePrefix(zoneName || 'Zone A') || 'P').toUpperCase();
        prefix = raw === 'VIP' || raw === 'EV' ? 'P' : raw;
    }
    let num = 1;
    while (existing.has(`${prefix}-${num}`)) num += 1;
    return `${prefix}-${num}`;
}

export default function CustomLotBlueprint({
    mode = 'live',
    parkingMap = [],
    spotTicketMap = {},
    canUseMultiZone = true,
    onSelectOccupiedSpot,
    onSelectEmptySpot,
    onSaveMap
}) {
    const normalizedZones = useMemo(
        () =>
            Array.isArray(parkingMap)
                ? parkingMap.map((z) => {
                    const elements = convertLegacyToElements(z);
                    return {
                        zone: z.zone || 'Main Garage',
                        elements,
                        spots: syncSpotsFromElements(elements)
                    };
                })
                : [],
        [parkingMap]
    );

    const [draftZones, setDraftZones] = useState(() => normalizedZones);
    const [activeZoneIdx, setActiveZoneIdx] = useState(0);
    const [activeTool, setActiveTool] = useState('select');
    const [stampRot, setStampRot] = useState(0);
    const [selectedId, setSelectedId] = useState(null);
    const [zoom, setZoom] = useState(1);
    const [saving, setSaving] = useState(false);
    const [savedToast, setSavedToast] = useState(false);

    const svgRef = useRef(null);
    const dragRef = useRef(null);
    const didDragRef = useRef(false);

    useEffect(() => {
        setDraftZones(JSON.parse(JSON.stringify(normalizedZones)));
    }, [normalizedZones]);

    const zones = mode === 'editor' ? draftZones : normalizedZones;
    const safeIdx = Math.min(activeZoneIdx, Math.max(0, zones.length - 1));
    const currentZone = zones[safeIdx];
    const selectedEl = useMemo(
        () => (currentZone?.elements || []).find((el) => el.id === selectedId) || null,
        [currentZone, selectedId]
    );

    const updateCurrentElements = (updater) => {
        setSavedToast(false);
        setDraftZones((prev) =>
            prev.map((z, idx) => {
                if (idx !== safeIdx) return z;
                const nextEls = updater(z.elements || []);
                return { ...z, elements: nextEls, spots: syncSpotsFromElements(nextEls) };
            })
        );
    };

    // Keyboard shortcuts: R to rotate, Delete/Backspace to delete selected tile
    useEffect(() => {
        if (mode !== 'editor') return undefined;
        const onKeyDown = (e) => {
            const tag = (e.target?.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea') return;
            if (e.key === 'r' || e.key === 'R') {
                e.preventDefault();
                if (selectedId) {
                    updateCurrentElements((els) =>
                        els.map((el) => (el.id === selectedId ? { ...el, rot: ((el.rot || 0) + 90) % 360 } : el))
                    );
                } else {
                    setStampRot((r) => (r + 90) % 360);
                }
            } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
                e.preventDefault();
                updateCurrentElements((els) => els.filter((el) => el.id !== selectedId));
                setSelectedId(null);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [mode, selectedId, safeIdx]);

    const getSvgCoords = (e) => {
        const rect = svgRef.current?.getBoundingClientRect();
        if (!rect || !rect.width || !rect.height) return { x: 540, y: 320 };
        const rawX = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
        const rawY = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
        return {
            x: Math.max(40, Math.min(CANVAS_W - 40, Math.round(rawX / SNAP) * SNAP)),
            y: Math.max(40, Math.min(CANVAS_H - 40, Math.round(rawY / SNAP) * SNAP))
        };
    };

    const handleCanvasClick = (e) => {
        if (mode !== 'editor') return;
        if (didDragRef.current) {
            didDragRef.current = false;
            return;
        }
        if (activeTool === 'select') {
            setSelectedId(null);
            return;
        }


        const { x, y } = getSvgCoords(e);

        if (activeTool === 'row_4') {
            updateCurrentElements((els) => {
                const next = [...els];
                const isVertRow = stampRot === 90 || stampRot === 270;
                for (let i = 0; i < 4; i += 1) {
                    const label = getNextLabel(next, currentZone.zone, 'spot');
                    const bx = isVertRow ? x : Math.min(CANVAS_W - 45, x + i * 56);
                    const by = isVertRow ? Math.min(CANVAS_H - 45, y + i * 56) : y;
                    next.push(mkEl(`el_${Date.now()}_${i}`, 'spot', bx, by, stampRot, label));
                }
                return next;
            });
            return;
        }

        const newId = `el_${Date.now()}_${Math.floor(Math.random() * 999)}`;
        updateCurrentElements((els) => {
            let label = '';
            if (PARKABLE_TYPES.has(activeTool)) {
                label = getNextLabel(els, currentZone.zone, activeTool);
            } else if (activeTool === 'entrance') label = 'IN';
            else if (activeTool === 'exit') label = 'OUT';
            else if (activeTool === 'lobby') label = 'LOBBY';
            else if (activeTool === 'wash') label = 'WASH BAY';
            return [...els, mkEl(newId, activeTool, x, y, stampRot, label)];
        });
        setSelectedId(newId);
    };

    const handleElementPointerDown = (e, el) => {
        e.stopPropagation();
        if (mode !== 'editor') {
            if (PARKABLE_TYPES.has(el.type)) {
                const tk = spotTicketMap[el.label];
                if (tk) onSelectOccupiedSpot?.(tk);
                else onSelectEmptySpot?.(el.label);
            }
            return;
        }

        setSelectedId(el.id);
        const pt = getSvgCoords(e);
        didDragRef.current = false;
        dragRef.current = {
            id: el.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            offsetX: pt.x - el.x,
            offsetY: pt.y - el.y,
            dragging: false
        };
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };

    const handleSvgPointerMove = (e) => {
        if (!dragRef.current || mode !== 'editor') return;
        const d = dragRef.current;
        if (!d.dragging) {
            const moved = Math.hypot(e.clientX - d.startClientX, e.clientY - d.startClientY);
            if (moved < 5) return; // Normal click stays selected without nudging
            d.dragging = true;
            didDragRef.current = true;
        }
        const pt = getSvgCoords(e);
        const nx = Math.max(36, Math.min(CANVAS_W - 36, Math.round((pt.x - d.offsetX) / SNAP) * SNAP));
        const ny = Math.max(36, Math.min(CANVAS_H - 36, Math.round((pt.y - d.offsetY) / SNAP) * SNAP));
        const dragId = d.id;
        updateCurrentElements((els) =>
            els.map((el) => (el.id === dragId ? { ...el, x: nx, y: ny } : el))
        );
    };

    const handleSvgPointerUp = () => {
        dragRef.current = null;
    };

    const handleRotateSelected = () => {
        if (selectedId) {
            updateCurrentElements((els) =>
                els.map((el) => (el.id === selectedId ? { ...el, rot: ((el.rot || 0) + 90) % 360 } : el))
            );
        } else {
            setStampRot((r) => (r + 90) % 360);
        }
    };

    const handleDuplicateSelected = () => {
        if (!selectedEl) return;
        const isHorizStall = selectedEl.rot === 90 || selectedEl.rot === 270;
        const dx = isHorizStall ? 0 : 56;
        const dy = isHorizStall ? 56 : 0;
        const newId = `el_${Date.now()}_dup`;
        updateCurrentElements((els) => {
            const nextLabel = PARKABLE_TYPES.has(selectedEl.type)
                ? getNextLabel(els, currentZone.zone, selectedEl.type)
                : selectedEl.label;
            return [
                ...els,
                {
                    ...selectedEl,
                    id: newId,
                    x: Math.min(CANVAS_W - 45, selectedEl.x + dx),
                    y: Math.min(CANVAS_H - 45, selectedEl.y + dy),
                    label: nextLabel
                }
            ];
        });
        setSelectedId(newId);
    };

    const handleChangeSelectedBayType = (newType) => {
        if (!selectedEl || !PARKABLE_TYPES.has(newType)) return;
        updateCurrentElements((els) => {
            const nextLabel = getNextLabel(
                els.filter((el) => el.id !== selectedEl.id),
                currentZone.zone,
                newType
            );
            return els.map((el) => (el.id === selectedEl.id ? { ...el, type: newType, label: nextLabel } : el));
        });
    };

    const handleApplyTemplate = (key) => {
        const tpl = TEMPLATES[key];
        if (!tpl) return;
        const built = tpl.build();
        updateCurrentElements(() => built);
        setSelectedId(null);
    };

    const handleAddZone = () => {
        const nextLetter = String.fromCharCode(65 + draftZones.length);
        const elements = buildRestaurantTemplate();
        setDraftZones((prev) => [
            ...prev,
            { zone: prev.length === 0 ? 'Level B1' : `Level ${nextLetter}`, elements, spots: syncSpotsFromElements(elements) }
        ]);
        setActiveZoneIdx(draftZones.length);
        setSelectedId(null);
        setSavedToast(false);
    };

    const handleDeleteZone = () => {
        if (draftZones.length <= 1) return;
        setDraftZones((prev) => prev.filter((_, i) => i !== safeIdx));
        setActiveZoneIdx(Math.max(0, safeIdx - 1));
        setSelectedId(null);
        setSavedToast(false);
    };

    const handleSave = async () => {
        if (!onSaveMap || saving) return;
        setSaving(true);
        try {
            const cleanPayload = draftZones.map((z) => ({
                zone: (z.zone || 'Main Garage').trim(),
                elements: z.elements || [],
                spots: syncSpotsFromElements(z.elements || [])
            }));
            await onSaveMap(cleanPayload);
            setSavedToast(true);
            setTimeout(() => setSavedToast(false), 3000);
        } finally {
            setSaving(false);
        }
    };

    if (!currentZone) {
        return (
            <div className="editor-card" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                <p style={{ margin: '0 0 14px 0', fontWeight: 600 }}>No parking blueprint configured yet.</p>
                {mode === 'editor' && (
                    <button type="button" onClick={handleAddZone} className="btn-green" style={{ width: 'auto', margin: '0 auto' }}>
                        <Plus size={16} />
                        <span>Create Architectural Blueprint</span>
                    </button>
                )}
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Zone Tabs + Zoom + Save */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {zones.map((z, idx) => {
                        const zSpots = syncSpotsFromElements(z.elements);
                        const occ = zSpots.filter((sp) => Boolean(spotTicketMap[sp])).length;
                        const isActive = idx === safeIdx;
                        return (
                            <button
                                key={`${z.zone}_${idx}`}
                                type="button"
                                onClick={() => { setActiveZoneIdx(idx); setSelectedId(null); }}
                                className={isActive ? 'btn-green' : 'btn-outline'}
                                style={{ width: 'auto', padding: '8px 14px', fontSize: '0.84rem', boxShadow: 'none' }}
                            >
                                <Layers size={14} />
                                <span>{z.zone}</span>
                                {mode === 'live' && <span style={{ opacity: 0.85, fontSize: '0.74rem' }}>({occ}/{zSpots.length})</span>}
                            </button>
                        );
                    })}

                    {mode === 'editor' && (
                        <button
                            type="button"
                            onClick={handleAddZone}
                            disabled={!canUseMultiZone && draftZones.length >= 2}
                            className="btn-outline"
                            style={{
                                width: 'auto',
                                padding: '8px 13px',
                                fontSize: '0.82rem',
                                boxShadow: 'none',
                                opacity: !canUseMultiZone && draftZones.length >= 2 ? 0.5 : 1,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                            }}
                        >
                            <Plus size={14} />
                            <span>Add Floor</span>
                        </button>
                    )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
                        className="btn-outline"
                        style={{ width: 'auto', padding: '7px 10px', boxShadow: 'none' }}
                        title="Zoom Out"
                    >
                        <ZoomOut size={15} />
                    </button>
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', minWidth: '42px', textAlign: 'center' }}>
                        {Math.round(zoom * 100)}%
                    </span>
                    <button
                        type="button"
                        onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.15).toFixed(2)))}
                        className="btn-outline"
                        style={{ width: 'auto', padding: '7px 10px', boxShadow: 'none' }}
                        title="Zoom In"
                    >
                        <ZoomIn size={15} />
                    </button>

                    {mode === 'editor' && (
                        <>
                            {savedToast && <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent-green)' }}>Saved!</span>}
                            <button type="button" onClick={handleSave} disabled={saving} className="btn-green" style={{ width: 'auto', padding: '9px 20px', fontSize: '0.86rem' }}>
                                <Check size={16} />
                                <span>{saving ? 'Saving...' : 'Save Live Blueprint'}</span>
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Editor Studio Toolbar */}
            {mode === 'editor' && (
                <div className="editor-card" style={{ marginBottom: 0, padding: '16px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 220px' }}>
                            <input
                                type="text"
                                className="vibrant-input"
                                style={{ maxWidth: '230px', marginBottom: 0, fontWeight: 800 }}
                                value={currentZone.zone}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setDraftZones((prev) => prev.map((z, i) => (i === safeIdx ? { ...z, zone: val } : z)));
                                    setSavedToast(false);
                                }}
                                placeholder="Floor / Zone Name"
                            />
                            {draftZones.length > 1 && (
                                <button type="button" onClick={handleDeleteZone} className="btn-action" style={{ padding: '9px 11px', width: 'auto' }} title="Delete Floor">
                                    <Trash2 size={15} />
                                </button>
                            )}
                        </div>

                        {/* 1-Click Templates */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span className="inline-icon-row" style={{ fontSize: '0.73rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                <Sparkles size={13} color="var(--accent-green)" />
                                <span>Templates:</span>
                            </span>
                            {Object.entries(TEMPLATES).map(([key, tpl]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => handleApplyTemplate(key)}
                                    className="btn-outline"
                                    style={{ width: 'auto', padding: '6px 11px', fontSize: '0.76rem', boxShadow: 'none' }}
                                >
                                    {tpl.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Tool Palette + Global Rotate Button */}
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                        {TOOLS.map(({ id, label, color, icon: Icon }) => {
                            const active = activeTool === id;
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => setActiveTool(id)}
                                    style={{
                                        padding: '6px 10px',
                                        borderRadius: '9px',
                                        border: active ? `2px solid ${color}` : '1.5px solid var(--card-border)',
                                        background: active ? `${color}22` : 'var(--bg-color)',
                                        color: active ? color : 'var(--text-main)',
                                        fontSize: '0.76rem',
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        fontFamily: 'var(--font-ui)',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px'
                                    }}
                                >
                                    <Icon size={13} />
                                    <span>{label}</span>
                                </button>
                            );
                        })}

                        <button
                            type="button"
                            onClick={handleRotateSelected}
                            className="btn-outline"
                            style={{
                                width: 'auto',
                                padding: '6px 12px',
                                fontSize: '0.76rem',
                                boxShadow: 'none',
                                borderColor: '#8b5cf6',
                                color: '#8b5cf6',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                marginInlineStart: 'auto'
                            }}
                            title="Rotate 90° (Shortcut: R)"
                        >
                            <RotateCw size={13} />
                            <span>Rotate 90° ({selectedEl ? `${selectedEl.rot || 0}°` : `${stampRot}°`})</span>
                        </button>
                    </div>

                    {/* Permanent Fixed-Height Inspector Bar (prevents map from jumping on select/drag) */}
                    <div
                        style={{
                            marginTop: '12px',
                            paddingTop: '12px',
                            borderTop: '1px solid var(--card-border)',
                            minHeight: '38px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            flexWrap: 'wrap'
                        }}
                    >
                        {selectedEl ? (
                            <>
                                <span style={{ fontSize: '0.76rem', fontWeight: 900, color: '#8b5cf6', textTransform: 'uppercase' }}>
                                    Selected: {selectedEl.type.replace('_', ' ')}
                                </span>

                                <input
                                    type="text"
                                    className="vibrant-input"
                                    style={{ width: '165px', padding: '6px 10px', marginBottom: 0, fontWeight: 800, fontSize: '0.84rem' }}
                                    placeholder="Custom label..."
                                    value={selectedEl.label || ''}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        updateCurrentElements((els) => els.map((el) => (el.id === selectedEl.id ? { ...el, label: val } : el)));
                                    }}
                                />

                                {PARKABLE_TYPES.has(selectedEl.type) && (
                                    <div style={{ display: 'inline-flex', gap: '4px' }}>
                                        {['spot', 'vip', 'ev'].map((bt) => (
                                            <button
                                                key={bt}
                                                type="button"
                                                onClick={() => handleChangeSelectedBayType(bt)}
                                                className={selectedEl.type === bt ? 'btn-green' : 'btn-outline'}
                                                style={{ width: 'auto', padding: '5px 10px', fontSize: '0.72rem', boxShadow: 'none', textTransform: 'uppercase' }}
                                            >
                                                {bt === 'spot' ? 'Std' : bt}
                                            </button>
                                        ))}
                                    </div>
                                )}

                                <button type="button" onClick={handleRotateSelected} className="btn-outline" style={{ width: 'auto', padding: '6px 10px', fontSize: '0.76rem', boxShadow: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <RotateCw size={13} />
                                    <span>Rotate</span>
                                </button>

                                <button type="button" onClick={handleDuplicateSelected} className="btn-outline" style={{ width: 'auto', padding: '6px 10px', fontSize: '0.76rem', boxShadow: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <Copy size={13} />
                                    <span>Duplicate</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        updateCurrentElements((els) => els.filter((el) => el.id !== selectedEl.id));
                                        setSelectedId(null);
                                    }}
                                    className="btn-action"
                                    style={{ width: 'auto', padding: '6px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                >
                                    <Trash2 size={13} />
                                    <span>Delete</span>
                                </button>
                            </>
                        ) : (
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                Click any tile to drag, rename, rotate (R), duplicate, or delete it.
                            </span>
                        )}
                    </div>
                </div>
            )}

            {/* Architectural Dark CAD Blueprint Canvas */}
            <div
                className="editor-card"
                style={{
                    marginBottom: 0,
                    padding: '12px',
                    background: '#0b1220',
                    border: '1.5px solid #1e293b',
                    overflow: 'auto'
                }}
            >
                <div style={{ width: `${Math.round(zoom * 100)}%`, minWidth: '760px', margin: '0 auto' }}>
                    <svg
                        ref={svgRef}
                        viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                        onClick={handleCanvasClick}
                        onPointerMove={handleSvgPointerMove}
                        onPointerUp={handleSvgPointerUp}
                        onPointerLeave={handleSvgPointerUp}
                        style={{
                            width: '100%',
                            height: 'auto',
                            display: 'block',
                            borderRadius: '14px',
                            background: '#0e1726',
                            cursor: mode === 'editor' && activeTool !== 'select' ? 'crosshair' : 'default',
                            userSelect: 'none',
                            touchAction: mode === 'editor' ? 'none' : 'auto'
                        }}
                    >
                        <defs>
                            <pattern id="cadGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.06)" strokeWidth="1" />
                            </pattern>
                        </defs>

                        {/* Asphalt Floor + Subtle CAD Grid + Architectural Perimeter Wall */}
                        <rect x="0" y="0" width={CANVAS_W} height={CANVAS_H} fill="#0e1726" />
                        {mode === 'editor' && (
                            <rect x="0" y="0" width={CANVAS_W} height={CANVAS_H} fill="url(#cadGrid)" />
                        )}
                        <rect
                            x="20"
                            y="20"
                            width={CANVAS_W - 40}
                            height={CANVAS_H - 40}
                            rx="14"
                            fill="none"
                            stroke="#334155"
                            strokeWidth="3"
                        />

                        {/* Watermark Floor Label */}
                        <text
                            x="40"
                            y="608"
                            fill="rgba(148,163,184,0.25)"
                            fontSize="12"
                            fontWeight="800"
                            letterSpacing="2"
                            fontFamily="Outfit, sans-serif"
                        >
                            {(currentZone.zone || 'GARAGE').toUpperCase()} • ARCHITECTURAL LIVE MAP
                        </text>

                        {/* Render Every Placed Blueprint Element */}
                        {(currentZone.elements || []).map((el) => {
                            const size = ITEM_SIZES[el.type] || { w: 48, h: 84 };
                            const hw = size.w / 2;
                            const hh = size.h / 2;
                            const isSelected = mode === 'editor' && selectedId === el.id;
                            const tk = PARKABLE_TYPES.has(el.type) && el.label ? spotTicketMap[el.label] : null;

                            // 1. PARKING BAYS (True Vertical Stalls + Rotatable 90°/180°/270°)
                            if (PARKABLE_TYPES.has(el.type)) {
                                let stroke = el.type === 'vip' ? '#f59e0b' : el.type === 'ev' ? '#0ea5e9' : '#64748b';
                                let fill = 'rgba(15, 23, 42, 0.72)';
                                let carColor = null;

                                if (mode === 'live' && tk) {
                                    if (tk.status === 'requested') {
                                        stroke = '#ef4444';
                                        fill = 'rgba(239, 68, 68, 0.24)';
                                        carColor = '#ef4444';
                                    } else if (tk.status === 'incoming' || tk.status === 'ready') {
                                        stroke = '#f59e0b';
                                        fill = 'rgba(245, 158, 11, 0.24)';
                                        carColor = '#f59e0b';
                                    } else {
                                        stroke = '#10b981';
                                        fill = 'rgba(16, 185, 129, 0.22)';
                                        carColor = el.type === 'vip' ? '#fbbf24' : '#10b981';
                                    }
                                } else if (el.type === 'vip') {
                                    fill = 'rgba(245, 158, 11, 0.1)';
                                } else if (el.type === 'ev') {
                                    fill = 'rgba(14, 165, 233, 0.1)';
                                }

                                return (
                                    <g
                                        key={el.id}
                                        transform={`translate(${el.x}, ${el.y}) rotate(${el.rot || 0})`}
                                        onPointerDown={(e) => handleElementPointerDown(e, el)}
                                        onClick={(e) => e.stopPropagation()}
                                        style={{ cursor: mode === 'editor' ? 'grab' : 'pointer' }}
                                    >
                                        {/* Bay Floor */}
                                        <rect x={-hw} y={-hh} width={size.w} height={size.h} rx="4" fill={fill} />
                                        {/* Real 3-Sided Painted Parking Stall Lines (Open at bottom entry side) */}
                                        <path
                                            d={`M ${-hw} ${hh} L ${-hw} ${-hh} L ${hw} ${-hh} L ${hw} ${hh}`}
                                            fill="none"
                                            stroke={isSelected ? '#a855f7' : stroke}
                                            strokeWidth={isSelected ? 3 : 2.2}
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                        {/* Tire Stop Bumper Bar near closed top end */}
                                        <line x1={-hw + 8} y1={-hh + 7} x2={hw - 8} y2={-hh + 7} stroke="rgba(148,163,184,0.35)" strokeWidth="2.5" strokeLinecap="round" />

                                        {/* Top-Down Sleek Car Silhouette when Occupied */}
                                        {mode === 'live' && tk ? (
                                            <g>
                                                {/* Ground shadow & subtle status aura */}
                                                <ellipse cx="0" cy="4" rx="18" ry="33" fill="rgba(2, 6, 23, 0.65)" />
                                                {/* Side mirrors */}
                                                <path d="M -15 -11 L -20 -9 L -19 -5 L -15 -7 Z" fill={carColor} stroke="#0f172a" strokeWidth="0.9" />
                                                <path d="M 15 -11 L 20 -9 L 19 -5 L 15 -7 Z" fill={carColor} stroke="#0f172a" strokeWidth="0.9" />
                                                {/* Sculpted luxury sedan/coupe chassis */}
                                                <path
                                                    d="M -11 -30 C -6 -33 6 -33 11 -30 C 15 -27 16 -18 16 -4 L 16 14 C 16 25 14 31 9 32 C 4 33 -4 33 -9 32 C -14 31 -16 25 -16 14 L -16 -4 C -16 -18 -15 -27 -11 -30 Z"
                                                    fill={carColor}
                                                    stroke="#0f172a"
                                                    strokeWidth="1.4"
                                                />
                                                {/* Sculpted hood crease lines */}
                                                <path d="M -9 -26 L -7 -13 M 9 -26 L 7 -13" stroke="rgba(255,255,255,0.28)" strokeWidth="1.1" strokeLinecap="round" />
                                                {/* Front wraparound windshield */}
                                                <path d="M -12 -13 C -7 -16 7 -16 12 -13 L 10 -3 C 5 -5 -5 -5 -10 -3 Z" fill="#0b1220" opacity="0.88" />
                                                {/* Panoramic glass roof */}
                                                <rect x="-9.5" y="-2" width="19" height="14" rx="4" fill="#0f172a" opacity="0.72" />
                                                <rect x="-7.5" y="0" width="15" height="9" rx="2.5" fill="rgba(148, 163, 184, 0.16)" />
                                                {/* Rear tapered glass */}
                                                <path d="M -10 13 C -5 14 5 14 10 13 L 11.5 22 C 6 24 -6 24 -11.5 22 Z" fill="#0b1220" opacity="0.85" />
                                                {/* LED Headlights (front) */}
                                                <path d="M -12 -28.5 Q -9 -31 -5.5 -29.5" fill="none" stroke="#e0f2fe" strokeWidth="2.2" strokeLinecap="round" />
                                                <path d="M 12 -28.5 Q 9 -31 5.5 -29.5" fill="none" stroke="#e0f2fe" strokeWidth="2.2" strokeLinecap="round" />
                                                {/* Full-width red LED taillight bar (rear) */}
                                                <path d="M -11 29.5 Q 0 31.5 11 29.5" fill="none" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" />
                                                {/* Upright Spot Pill */}
                                                <g transform={`rotate(${-(el.rot || 0)})`}>
                                                    <rect x="-22" y="-8.5" width="44" height="17" rx="8.5" fill="rgba(2, 6, 23, 0.92)" stroke={stroke} strokeWidth="1.1" />
                                                    <text x="0" y="3.5" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="900" fontFamily="Outfit, sans-serif">
                                                        {el.label}
                                                    </text>
                                                </g>
                                            </g>
                                        ) : (
                                            <g transform={`rotate(${-(el.rot || 0)})`}>
                                                <text x="0" y="-2" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="800" fontFamily="Outfit, sans-serif">
                                                    {el.label}
                                                </text>
                                                <text
                                                    x="0"
                                                    y="14"
                                                    textAnchor="middle"
                                                    fill={el.type === 'vip' ? '#fbbf24' : el.type === 'ev' ? '#38bdf8' : '#64748b'}
                                                    fontSize="8.5"
                                                    fontWeight="800"
                                                    fontFamily="Outfit, sans-serif"
                                                >
                                                    {el.type === 'vip' ? 'VIP' : el.type === 'ev' ? 'EV' : 'OPEN'}
                                                </text>
                                            </g>
                                        )}

                                        {isSelected && (
                                            <rect x={-hw - 4} y={-hh - 4} width={size.w + 8} height={size.h + 8} rx="6" fill="none" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="4 3" />
                                        )}
                                    </g>
                                );
                            }

                            // 2. BOLD TWO-WAY OPPOSING LANE ARROWS (Rotatable!)
                            if (el.type === 'arrow_twoway') {
                                return (
                                    <g
                                        key={el.id}
                                        transform={`translate(${el.x}, ${el.y}) rotate(${el.rot || 0})`}
                                        onPointerDown={(e) => handleElementPointerDown(e, el)}
                                        onClick={(e) => e.stopPropagation()}
                                        style={{ cursor: mode === 'editor' ? 'grab' : 'default' }}
                                    >
                                        <rect x={-hw} y={-hh} width={size.w} height={size.h} rx="6" fill="rgba(148,163,184,0.06)" />
                                        {/* Top Arrow -> */}
                                        <path d="M -32 -10 L 22 -10 L 22 -15 L 36 -10 L 22 -5 L 22 -10" fill="#cbd5e1" stroke="#cbd5e1" strokeWidth="2.4" strokeLinejoin="round" />
                                        {/* Center Horizontal Dashed Lane Line */}
                                        <line x1={-hw + 4} y1="0" x2={hw - 4} y2="0" stroke="rgba(226,232,240,0.35)" strokeWidth="2" strokeDasharray="7 5" />
                                        {/* Bottom Opposing Arrow <- */}
                                        <path d="M 32 10 L -22 10 L -22 15 L -36 10 L -22 5 L -22 10" fill="#cbd5e1" stroke="#cbd5e1" strokeWidth="2.4" strokeLinejoin="round" />
                                        {el.label && (
                                            <text x="0" y="3" textAnchor="middle" fill="#34d399" fontSize="9" fontWeight="900" fontFamily="Outfit, sans-serif">
                                                {el.label}
                                            </text>
                                        )}
                                        {isSelected && (
                                            <rect x={-hw - 4} y={-hh - 4} width={size.w + 8} height={size.h + 8} rx="6" fill="none" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="4 3" />
                                        )}
                                    </g>
                                );
                            }

                            // 3. BOLD ONE-WAY ROAD ARROW (Rotatable!)
                            if (el.type === 'arrow_oneway') {
                                return (
                                    <g
                                        key={el.id}
                                        transform={`translate(${el.x}, ${el.y}) rotate(${el.rot || 0})`}
                                        onPointerDown={(e) => handleElementPointerDown(e, el)}
                                        onClick={(e) => e.stopPropagation()}
                                        style={{ cursor: mode === 'editor' ? 'grab' : 'default' }}
                                    >
                                        <rect x={-hw} y={-hh} width={size.w} height={size.h} rx="6" fill="transparent" />
                                        <path d="M -28 0 L 14 0 L 14 -8 L 32 0 L 14 8 L 14 0" fill="#e2e8f0" stroke="#e2e8f0" strokeWidth="3.2" strokeLinejoin="round" />
                                        {el.label && (
                                            <text x="0" y="-12" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="800" fontFamily="Outfit, sans-serif">
                                                {el.label}
                                            </text>
                                        )}
                                        {isSelected && (
                                            <rect x={-hw - 4} y={-hh - 4} width={size.w + 8} height={size.h + 8} rx="6" fill="none" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="4 3" />
                                        )}
                                    </g>
                                );
                            }

                            // 4. PAINTED DASHED LANE DIVIDER LINE (Rotatable!)
                            if (el.type === 'lane_line') {
                                return (
                                    <g
                                        key={el.id}
                                        transform={`translate(${el.x}, ${el.y}) rotate(${el.rot || 0})`}
                                        onPointerDown={(e) => handleElementPointerDown(e, el)}
                                        onClick={(e) => e.stopPropagation()}
                                        style={{ cursor: mode === 'editor' ? 'grab' : 'default' }}
                                    >
                                        <rect x={-hw} y={-10} width={size.w} height={20} fill="transparent" />
                                        <line x1={-hw} y1="0" x2={hw} y2="0" stroke="rgba(226,232,240,0.45)" strokeWidth="2.5" strokeDasharray="10 7" />
                                        {isSelected && (
                                            <rect x={-hw - 4} y={-10} width={size.w + 8} height={20} rx="4" fill="none" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="4 3" />
                                        )}
                                    </g>
                                );
                            }

                            // 5. ARCHITECTURAL BLOCKS (Entrance, Exit, Lobby/Elevator, Wash Bay, Pillar)
                            let blockFill = '#1e293b';
                            let blockStroke = '#475569';
                            let textColor = '#e2e8f0';
                            if (el.type === 'entrance') {
                                blockFill = 'rgba(34, 197, 94, 0.2)';
                                blockStroke = '#22c55e';
                                textColor = '#86efac';
                            } else if (el.type === 'exit') {
                                blockFill = 'rgba(239, 68, 68, 0.2)';
                                blockStroke = '#ef4444';
                                textColor = '#fca5a5';
                            } else if (el.type === 'lobby') {
                                blockFill = 'rgba(139, 92, 246, 0.22)';
                                blockStroke = '#a855f7';
                                textColor = '#e9d5ff';
                            } else if (el.type === 'wash') {
                                blockFill = 'rgba(14, 165, 233, 0.22)';
                                blockStroke = '#0ea5e9';
                                textColor = '#bae6fd';
                            }

                            return (
                                <g
                                    key={el.id}
                                    transform={`translate(${el.x}, ${el.y}) rotate(${el.rot || 0})`}
                                    onPointerDown={(e) => handleElementPointerDown(e, el)}
                                    onClick={(e) => e.stopPropagation()}
                                    style={{ cursor: mode === 'editor' ? 'grab' : 'default' }}
                                >
                                    <rect
                                        x={-hw}
                                        y={-hh}
                                        width={size.w}
                                        height={size.h}
                                        rx="7"
                                        fill={blockFill}
                                        stroke={isSelected ? '#a855f7' : blockStroke}
                                        strokeWidth={isSelected ? 3 : 2}
                                    />
                                    {el.type === 'pillar' && !el.label ? (
                                        <path d={`M ${-hw + 8} ${-hh + 8} L ${hw - 8} ${hh - 8} M ${hw - 8} ${-hh + 8} L ${-hw + 8} ${hh - 8}`} stroke="#475569" strokeWidth="2" />
                                    ) : (
                                        <text x="0" y="4" textAnchor="middle" fill={textColor} fontSize="10.5" fontWeight="900" letterSpacing="0.6" fontFamily="Outfit, sans-serif">
                                            {(el.label || el.type).toUpperCase()}
                                        </text>
                                    )}
                                    {isSelected && (
                                        <rect x={-hw - 4} y={-hh - 4} width={size.w + 8} height={size.h + 8} rx="8" fill="none" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="4 3" />
                                    )}
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>
        </div>
    );
}