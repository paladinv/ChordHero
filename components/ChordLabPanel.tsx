"use client";

import { Children, useEffect, useMemo, useRef, useState } from "react";
import { CHORD_LIBRARY, type ChordLibraryItem } from "../lib/chords";
import { actualChordName, chordTones, completenessAudit, functionalAlternatives, inversionBassDegree, nearestEquivalent, optimizeProgressionRoutes, reviewQueue, soundingMidi, soundingSummary, transitionEstimate, voiceLeading, voicingIntent, type ChordLabTuning, type LabStats, type ProgressionRoute } from "../lib/chordLab";
import { scoreTransition, type HarmonyMode } from "../lib/harmony";
import ChordDiagram from "./ChordDiagram";
import { auditChordLibrary, buildChordQualityReport, chordLibraryCoverage, scoreVoicing, validateChordCollections, type ChordCollection } from "../lib/chordLibraryEnhancements";
import { validateChordOverrides, type ChordOverride } from "../lib/chordOverrides";
import { chordSpellingContext, spellPitchClass, type KeySpellingContext, type NoteSpelling } from "../lib/noteSpelling";
import { CHORD_QUALITIES } from "../lib/chordQualities";
import { buildLocalShapeReviewPacket, classifyFingerMovements, identifyChordFromPitchClasses, importLocalShapeReviewPacket, LIBRARY_BACKUP_VERSION, LOCAL_CHORDS_KEY, PENDING_SHAPE_REVIEWS_KEY, provenanceConfidence, recordHumanShapeReview, suggestVoicingCorrections, TRANSITION_LOG_KEY, validateLibraryBackup, validateLocalChordShapes, validatePendingShapeReviews, validateSoundingHarmony, validateTransitionLog, type HumanReviewDecision, type LocalChordShape, type PendingShapeReview, type TransitionEvent } from "../lib/chordLibraryWorkflow";

const TODAY_KEY = "chord-hero-pinned-today-v1";
const MAX_PINNED = 12;
const PANEL_KEY = "chord-hero-lab-panels-v1";
const CHORD_BY_ID = new Map(CHORD_LIBRARY.map(entry => [entry.id, entry]));
const CHORD_ID_SET = new Set(CHORD_BY_ID.keys());
const qualitySuffix: Record<string,string> = Object.fromEntries(CHORD_QUALITIES.map(quality => [quality.id, quality.suffix]));
const PANEL_IDS = ["intent","equivalent","tones","placement","transition","alternatives","fret","leading","review","audit","pitchLock","progression","blind","omissions","tradeoff","editor","score","collections","progress","quality","maintenance","provenance","transitionPractice","fingerInspector","customShape","backup"];
function FingerPathDiagram({ from, to, moves, visibleThrough = -1 }: { from: ChordLibraryItem; to: ChordLibraryItem; moves: ReturnType<typeof classifyFingerMovements>; visibleThrough?: number }) {
  const [routeStep, setRouteStep] = useState(visibleThrough);
  const [playing, setPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const timerRef = useRef<number | null>(null);
  useEffect(() => { const media = window.matchMedia?.("(prefers-reduced-motion: reduce)"); const update = () => setReducedMotion(Boolean(media?.matches)); update(); media?.addEventListener?.("change", update); return () => media?.removeEventListener?.("change", update); }, []);
  useEffect(() => { setRouteStep(-1); setPlaying(false); }, [from.id, to.id]);
  useEffect(() => { if (!playing || reducedMotion || !moves.length) return; timerRef.current = window.setInterval(() => setRouteStep((current) => { if (current >= moves.length - 1) { if (timerRef.current !== null) window.clearInterval(timerRef.current); timerRef.current = null; setPlaying(false); return current; } return current + 1; }), 700); return () => { if (timerRef.current !== null) window.clearInterval(timerRef.current); timerRef.current = null; }; }, [playing, reducedMotion, moves.length]);
  useEffect(() => () => { if (timerRef.current !== null) window.clearInterval(timerRef.current); }, []);
  const boardX = [18, 422];
  const boardY = 34;
  const boardWidth = 150;
  const gap = 24;
  const baseFret = (entry: ChordLibraryItem) => { const frets = entry.chord.frets.filter(f => f > 0); return frets.length ? Math.min(...frets) : 1; };
  const yFor = (entry: ChordLibraryItem, fret: number) => fret <= 0 ? boardY - 13 : boardY + Math.max(0, Math.min(4, fret - baseFret(entry) + 0.5)) * gap;
  const contactX = (origin: number, stringIndex: number) => origin + stringIndex * (boardWidth / 5);
  const entries = [from, to];
  return <figure className="finger-path-figure">
    <svg className="finger-path-svg" viewBox="0 0 600 176" role="img" aria-label={`Finger movement diagram from ${from.chord.name} to ${to.chord.name}. Left fretboard is the starting shape; right fretboard is the destination. Arrows connect corresponding strings and are labeled with finger numbers.`}>
      <text x="92" y="16" textAnchor="middle" className="finger-path-heading">START · {from.chord.name}</text><text x="496" y="16" textAnchor="middle" className="finger-path-heading">END · {to.chord.name}</text>
      {entries.map((entry, board) => <g key={`board-${board}`}>
        {Array.from({length:6},(_,string)=><line key={`s-${board}-${string}`} x1={contactX(boardX[board],string)} x2={contactX(boardX[board],string)} y1={boardY} y2={boardY+gap*4} className="finger-path-string"/>)}
        {Array.from({length:5},(_,fret)=><line key={`f-${board}-${fret}`} x1={boardX[board]} x2={boardX[board]+boardWidth} y1={boardY+fret*gap} y2={boardY+fret*gap} className="finger-path-fret"/>)}
        <text x={boardX[board]} y="160" className="finger-path-meta">{`Frets ${baseFret(entry)}–${baseFret(entry)+4}; strings 6 → 1`}</text>
      </g>)}
      {moves.map((move, moveIndex) => {
        if (routeStep >= 0 && moveIndex > routeStep) return null;
        const index = 6 - move.string, x1 = contactX(boardX[0], index), x2 = contactX(boardX[1], index);
        const y1 = yFor(from, move.fromFret), y2 = yFor(to, move.toFret);
        const fingerLabel = move.fromFinger || move.toFinger ? `F${move.fromFinger ?? "—"}→F${move.toFinger ?? "—"}` : "?";
        return <g key={`path-${move.string}`}>
          <path d={`M ${x1} ${y1} C ${x1+75} ${y1}, ${x2-75} ${y2}, ${x2} ${y2}`} className={`finger-path-route finger-path-${move.state.replace(/\s/g,"-")}${playing ? " finger-path-playing" : ""}`} markerEnd="url(#finger-path-arrow)" />
          {move.fromFret >= 0 && <g><circle cx={x1} cy={y1} r="8" className="finger-path-start"/><text x={x1} y={y1+3} textAnchor="middle" className="finger-path-number">{move.fromFinger ?? "·"}</text></g>}
          {move.toFret >= 0 && <g><circle cx={x2} cy={y2} r="8" className="finger-path-end"/><text x={x2} y={y2+3} textAnchor="middle" className="finger-path-number finger-path-number-end">{move.toFinger ?? "·"}</text></g>}
          <text x={(x1+x2)/2} y={(y1+y2)/2-5} textAnchor="middle" className="finger-path-label">{`S${move.string} ${fingerLabel}`}</text>
        </g>;
      })}
      <defs><marker id="finger-path-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 z" className="finger-path-arrowhead"/></marker></defs>
    </svg>
    {moves.length ? <div className="chip-row" aria-label="Finger route playback controls"><button className="btn" type="button" onClick={() => { if (timerRef.current !== null) window.clearInterval(timerRef.current); timerRef.current = null; setPlaying(false); setRouteStep(-1); }}>Reset route</button><button className="btn primary" type="button" disabled={reducedMotion} onClick={() => { setRouteStep((current) => current < 0 ? 0 : current); setPlaying(true); }}>{playing ? "Playing route…" : "Play route"}</button><button className="btn" type="button" onClick={() => { if (timerRef.current !== null) window.clearInterval(timerRef.current); timerRef.current = null; setPlaying(false); setRouteStep((current) => Math.min(moves.length - 1, current + 1)); }}>Step next</button><span role="status" aria-live="polite">{reducedMotion ? "Animation reduced by system preference; use Step next." : routeStep < 0 ? "Route idle; playback starts only when requested." : `Route step ${routeStep + 1} of ${moves.length}${playing ? " · playing" : " · paused"}`}</span></div> : null}
    <figcaption>Numbers mark fingers; arrows trace each string’s start-to-end contact. “Held” means same fret and finger; “re-fret” means the finger assignment changes. The accompanying labels remain available as text.</figcaption>
  </figure>;
}
type Props = { selected: ChordLibraryItem; entries: ChordLibraryItem[]; comparison: ChordLibraryItem | null; tuning: ChordLabTuning; capo: number; stats: Record<string, LabStats>; harmonyKey: string; mode: HarmonyMode; selectionNotice: string; blindActive: boolean; onBlindActiveChange: (active:boolean)=>void; onSelect: (entry: ChordLibraryItem) => void; onPlay: (midi: number) => void | Promise<void>; onPlayChord:(entry:ChordLibraryItem)=>Promise<void>; override?: ChordOverride; overrides: Record<string, ChordOverride>; onImportOverrides:(value:unknown)=>void; onSaveOverride:(override:ChordOverride)=>void; onClearOverride:()=>void; handSpanCm:number; scaleLengthInches:number; action:"low"|"medium"|"high"; spelling: NoteSpelling };

export default function ChordLabPanel({ selected, entries, comparison, tuning, capo, stats, harmonyKey, mode, selectionNotice, blindActive, onBlindActiveChange, onSelect, onPlay, onPlayChord, override, overrides, onImportOverrides, onSaveOverride, onClearOverride, handSpanCm, scaleLengthInches, action, spelling }: Props) {
  const keySpellingContext = useMemo<KeySpellingContext>(() => ({ tonic: harmonyKey, mode }), [harmonyKey, mode]);
  const spellChordPitch = (entry: ChordLibraryItem, pitch: number) => spellPitchClass(pitch, spelling, chordSpellingContext(entry.root, entry.quality, keySpellingContext, capo, spelling));
  const [hydrated, setHydrated] = useState(false);
  const [todayIds, setTodayIds] = useState<string[]>([]);
  const [genre, setGenre] = useState("Pop"); const [tempo, setTempo] = useState(100);
  const [minFret, setMinFret] = useState(""); const [maxFret, setMaxFret] = useState("");
  const [placing, setPlacing] = useState(false);
  const [placementStep, setPlacementStep] = useState(0);
  const [panelOrder, setPanelOrder] = useState<string[]>(PANEL_IDS);
  const [hiddenPanels, setHiddenPanels] = useState<string[]>([]);
  const [reportCategory, setReportCategory] = useState("Diagram issue"); const [reportNote, setReportNote] = useState("");
  const [sequenceText,setSequenceText]=useState(""); const [sequenceResult,setSequenceResult]=useState(""); const [sequenceRoutes,setSequenceRoutes]=useState<ProgressionRoute[]>([]); const [routeTempo,setRouteTempo]=useState(90); const [preferredRoute,setPreferredRoute]=useState<"A"|"B"|null>(null); const [routePlaybackStatus,setRoutePlaybackStatus]=useState("");
  const [blindMap,setBlindMap]=useState<readonly [0|1,0|1]>([0,1]); const [blindVote,setBlindVote]=useState<"A"|"B"|null>(null); const [blindBusy,setBlindBusy]=useState(false); const [blindError,setBlindError]=useState("");
  const [blindPair,setBlindPair]=useState("");
  const blindSignature=`${selected.id}|${comparison?.id??""}|${tuning.label}|${tuning.semitoneOffsets.join(",")}|${capo}`;
  const [bassLock, setBassLock] = useState<number | null>(null); const [melodyLock, setMelodyLock] = useState<number | null>(null);
  const [intentionalOmissions,setIntentionalOmissions]=useState<number[]>([]); const [melodyTone,setMelodyTone]=useState<number|null>(null);
  const [collections,setCollections]=useState<ChordCollection[]>([]); const [collectionName,setCollectionName]=useState(""); const [activeCollectionId,setActiveCollectionId]=useState("");
  const [draftFrets,setDraftFrets]=useState<number[]>(selected.chord.frets); const [draftFingers,setDraftFingers]=useState<Array<1|2|3|4|null>>(selected.chord.fingers??Array(6).fill(null)); const [draftRoot,setDraftRoot]=useState(selected.root); const [draftQuality,setDraftQuality]=useState(selected.quality); const [draftInversion,setDraftInversion]=useState<"standard"|"inverted">(selected.inversion);
  const [draftLabel,setDraftLabel]=useState(selected.chord.name);
  const [overrideHistory,setOverrideHistory]=useState<ChordOverride[]>([]);
  const [localShapes,setLocalShapes]=useState<LocalChordShape[]>([]); const [transitionLog,setTransitionLog]=useState<TransitionEvent[]>([]);
  const [customFrets,setCustomFrets]=useState<number[]>(Array(6).fill(-1)); const [customRoot,setCustomRoot]=useState("C"); const [customQuality,setCustomQuality]=useState("major"); const [midiRawCounts,setMidiRawCounts]=useState<Record<number,number>>({}); const [midiStatus,setMidiStatus]=useState("MIDI is disconnected."); const midiCleanup=useRef<(() => void)|null>(null);
  const [backupStatus,setBackupStatus]=useState(""); const [pendingBackup,setPendingBackup]=useState<unknown>(null); const importFileRef=useRef<HTMLInputElement|null>(null); const reviewFileRef=useRef<HTMLInputElement|null>(null); const [maintenanceRows,setMaintenanceRows]=useState<Array<{entry:ChordLibraryItem;kind:string;detail:string}>>([]); const [customMidiEnabled,setCustomMidiEnabled]=useState(false);
  const [pendingShapeReviews,setPendingShapeReviews]=useState<PendingShapeReview[]>([]); const [reviewerName,setReviewerName]=useState(""); const [reviewNote,setReviewNote]=useState("");
  const [coverageReport,setCoverageReport]=useState<ReturnType<typeof chordLibraryCoverage>|null>(null);
  const [correctionRows,setCorrectionRows]=useState<ReturnType<typeof suggestVoicingCorrections>>([]);
  const blindTimerRef=useRef<number|null>(null); const reportTimerRef=useRef<number|null>(null); const reportUrlRef=useRef<string|null>(null); const routeTimerRefs=useRef<number[]>([]);
  const fingerRouteTimerRef = useRef<number | null>(null);
  const [fingerRoutePlaying, setFingerRoutePlaying] = useState(false); const [fingerRouteStep, setFingerRouteStep] = useState(-1); const [fingerRouteReducedMotion, setFingerRouteReducedMotion] = useState(false);
  useEffect(() => {
    try {
      const layout: unknown = JSON.parse(localStorage.getItem(PANEL_KEY) ?? "null");
      if (layout && typeof layout === "object" && !Array.isArray(layout)) {
        const v = layout as {order?:unknown;hidden?:unknown};
        if (Array.isArray(v.order)) { const order = v.order.filter((id): id is string => typeof id === "string" && PANEL_IDS.includes(id)); setPanelOrder([...new Set([...order, ...PANEL_IDS])]); }
        if (Array.isArray(v.hidden)) setHiddenPanels([...new Set(v.hidden.filter((id): id is string => typeof id === "string" && PANEL_IDS.includes(id))) ]);
      }
      const value: unknown = JSON.parse(localStorage.getItem(TODAY_KEY) ?? "[]");
      if (Array.isArray(value)) setTodayIds([...new Set(value.filter((id): id is string => typeof id === "string" && CHORD_ID_SET.has(id)))].slice(0, MAX_PINNED));
      setCollections(validateChordCollections(JSON.parse(localStorage.getItem("chord-hero-user-collections-v1") ?? "[]")));
      setLocalShapes(validateLocalChordShapes(JSON.parse(localStorage.getItem(LOCAL_CHORDS_KEY) ?? "[]")));
      setTransitionLog(validateTransitionLog(JSON.parse(localStorage.getItem(TRANSITION_LOG_KEY) ?? "[]")));
      setPendingShapeReviews(validatePendingShapeReviews(JSON.parse(localStorage.getItem(PENDING_SHAPE_REVIEWS_KEY) ?? "[]")));
    } catch { setTodayIds([]); }
    setHydrated(true);
  }, []);
  useEffect(() => { if (hydrated) { try { localStorage.setItem(PANEL_KEY, JSON.stringify({ order: panelOrder, hidden: hiddenPanels })); } catch { /* Keep preferences in memory if storage is unavailable. */ } } }, [hydrated, panelOrder, hiddenPanels]);
  useEffect(() => { if (hydrated) { try { localStorage.setItem(TODAY_KEY, JSON.stringify(todayIds.slice(0, MAX_PINNED))); } catch { /* Keep the in-memory set usable when storage is unavailable. */ } } }, [hydrated, todayIds]);
  useEffect(() => { if (hydrated) { try { localStorage.setItem("chord-hero-user-collections-v1", JSON.stringify(validateChordCollections(collections))); } catch { /* Keep this session usable if storage is unavailable. */ } } }, [hydrated, collections]);
  useEffect(() => { if (hydrated) { try { localStorage.setItem(LOCAL_CHORDS_KEY, JSON.stringify(validateLocalChordShapes(localShapes))); } catch { /* Local editing remains available for this session. */ } } }, [hydrated, localShapes]);
  useEffect(() => {
    if (!hydrated) return;
    const safeLog = validateTransitionLog(transitionLog);
    try { localStorage.setItem(TRANSITION_LOG_KEY, JSON.stringify(safeLog)); } catch { /* Keep this session usable if storage is unavailable. */ }
    window.dispatchEvent(new CustomEvent("chord-hero-transition-log-change", { detail: safeLog }));
  }, [hydrated, transitionLog]);
  useEffect(() => { if (hydrated) { try { localStorage.setItem(PENDING_SHAPE_REVIEWS_KEY, JSON.stringify(validatePendingShapeReviews(pendingShapeReviews))); } catch { /* Keep this session's pending review queue available in memory. */ } } }, [hydrated, pendingShapeReviews]);
  useEffect(() => { setDraftFrets(override?.chord.frets ?? selected.chord.frets); setDraftFingers(override?.chord.fingers ?? selected.chord.fingers ?? Array(6).fill(null)); setDraftRoot(override?.root ?? selected.root); setDraftQuality(override?.quality ?? selected.quality); setDraftInversion(override?.inversion ?? selected.inversion); setDraftLabel(override?.displayLabel ?? selected.chord.name); }, [selected.id, selected.chord.frets, selected.chord.fingers, selected.chord.name, selected.root, selected.quality, selected.inversion, override]);
  useEffect(()=>{try{const value=JSON.parse(localStorage.getItem(`chord-hero-override-history-${selected.id}`)??"[]");setOverrideHistory(Array.isArray(value)?value.slice(-10).flatMap(item=>{const valid=validateChordOverrides({[selected.id]:item})[selected.id];return valid?[valid]:[]}):[]);}catch{setOverrideHistory([]);}},[selected.id]);
  useEffect(()=>{if(blindActive&&blindPair!==blindSignature){onBlindActiveChange(false);setBlindVote(null);setBlindError("");}},[blindActive,blindPair,blindSignature,onBlindActiveChange]);
  useEffect(()=>()=>{if(blindTimerRef.current!==null)window.clearTimeout(blindTimerRef.current);if(reportTimerRef.current!==null)window.clearTimeout(reportTimerRef.current);if(reportUrlRef.current)URL.revokeObjectURL(reportUrlRef.current);routeTimerRefs.current.forEach(timer=>window.clearTimeout(timer));routeTimerRefs.current=[];},[]);
  useEffect(()=>{routeTimerRefs.current.forEach(timer=>window.clearTimeout(timer));routeTimerRefs.current=[];},[sequenceText,routeTempo,tuning.label,capo]);
  useEffect(()=>()=>midiCleanup.current?.(),[]);
  useEffect(()=>{setIntentionalOmissions([]);},[selected.id,tuning.label,capo]);

  const toneRows = useMemo(() => chordTones(selected, tuning, capo, spelling, keySpellingContext), [selected, tuning, capo, spelling, keySpellingContext]);
  const audit = useMemo(() => completenessAudit(selected, tuning, capo, intentionalOmissions, spelling, keySpellingContext), [selected, tuning, capo, intentionalOmissions, spelling, keySpellingContext]);
  const sounding = useMemo(() => soundingSummary(selected, tuning, capo, spelling, keySpellingContext), [selected, tuning, capo, spelling, keySpellingContext]);
  const equivalent = useMemo(() => nearestEquivalent(selected, entries, tuning, capo), [selected, entries, tuning, capo]);
  const reviews = useMemo(() => reviewQueue(CHORD_LIBRARY, stats), [stats]);
  const substitutions = useMemo(() => functionalAlternatives(selected, CHORD_LIBRARY, harmonyKey, mode).map(item => { const from=new Set(soundingSummary(selected,tuning,capo,spelling,keySpellingContext).pitches), to=new Set(soundingSummary(item.entry,tuning,capo,spelling,keySpellingContext).pitches); return { ...item, difficulty: (item.entry.difficultyTags.includes("barre") ? "barre" : "no barre") + (item.entry.difficultyTags.includes("stretch") ? ", stretch" : ", compact reach"), transition: scoreTransition(selected.chord, item.entry.chord).score, shared:[...from].filter(n=>to.has(n)), lost:[...from].filter(n=>!to.has(n)), added:[...to].filter(n=>!from.has(n)) }; }).sort((a, b) => a.transition - b.transition).slice(0, 6), [harmonyKey, mode, selected, tuning, capo, spelling, keySpellingContext]);
  const transitions = useMemo(() => {
    const bestByIdentity = new Map<string, { entry: ChordLibraryItem; score: number }>();
    CHORD_LIBRARY.filter(e => e.id !== selected.id && (e.root !== selected.root || e.quality !== selected.quality)).forEach(entry => {
      const score = transitionEstimate(selected, entry, genre, harmonyKey, mode, tempo), identity = `${entry.root}:${entry.quality}`;
      if (!bestByIdentity.has(identity) || score > bestByIdentity.get(identity)!.score) bestByIdentity.set(identity, { entry, score });
    });
    return [...bestByIdentity.values()].sort((a, b) => b.score - a.score).slice(0, 5);
  }, [genre, harmonyKey, mode, selected, tempo]);
  const visibleByFret = useMemo(() => {
    const min = minFret === "" ? null : Number(minFret), max = maxFret === "" ? null : Number(maxFret);
    if (min !== null && max !== null && min > max) return [];
    return CHORD_LIBRARY.filter(e => e.chord.frets.some(f => f >= 0) && e.chord.frets.every(f => f < 0 || ((min === null || f === 0 || f >= min) && (max === null || f <= max)))).slice(0, 12);
  }, [maxFret, minFret]);
  const pitchMatches = useMemo(() => CHORD_LIBRARY.filter(entry => {
    if (entry.chord.frets.length !== 6 || tuning.semitoneOffsets.length !== 6) return false;
    const notes = entry.chord.frets.flatMap((f,i)=>f<0?[]:[40+[0,5,10,15,19,24][i]+(tuning.semitoneOffsets[i]??0)+f+capo]);
    return notes.length > 0 && (bassLock === null || Math.min(...notes)%12 === bassLock) && (melodyLock === null || Math.max(...notes)%12 === melodyLock);
  }).slice(0,8), [bassLock,melodyLock,tuning,capo]);
  const steps = selected.chord.frets.flatMap((fret, i) => fret > 0 ? [{ string: 6 - i, fret, finger: selected.chord.fingers?.[i] }] : []);
  const setPanelHidden = (id: string) => setHiddenPanels(v => v.includes(id) ? v.filter(x => x !== id) : [...v, id]);
  const movePanel = (id: string, delta: number) => setPanelOrder(v => { const i=v.indexOf(id), j=Math.max(0,Math.min(v.length-1,i+delta)); const n=[...v]; n.splice(i,1); n.splice(j,0,id); return n; });
  const panelLabel = (id:string) => ({intent:"Voicing intent",equivalent:"Alternate tuning",tones:"Chord-tone ear check",placement:"Slow placement",transition:"Transition estimate",alternatives:"Functional alternatives",fret:"Fret-position filter",leading:"Voice-leading path",review:"Review queue",audit:"Completeness audit & report",pitchLock:"Bass / melody locks",progression:"Progression optimizer",blind:"Blind A/B listening",omissions:"Intentional omissions",tradeoff:"Substitution tone tradeoffs",editor:"Local chord-data editor",score:"Voicing score",collections:"My chord collections",progress:"Progress snapshot",quality:"Library data quality",maintenance:"Data maintenance queue",provenance:"Chord provenance and confidence",backup:"Local backup / restore",transitionPractice:"Observed transition practice",fingerInspector:"Finger movement inspector",customShape:"Custom shape entry"}[id] ?? id);
  const report = () => {
    const record = { chordId:selected.id, frets:selected.chord.frets, fingers:selected.chord.fingers ?? [], tuning:tuning.label, capo, category:reportCategory.slice(0,48), note:reportNote.trim().slice(0,2000), timestamp:new Date().toISOString() };
    try { const prior=JSON.parse(localStorage.getItem("chord-hero-diagram-reports-v1")??"[]"); const rows=Array.isArray(prior)?prior.filter(x=>x&&typeof x==="object").slice(-19):[]; localStorage.setItem("chord-hero-diagram-reports-v1",JSON.stringify([...rows,record])); } catch { /* Export remains available when local storage is blocked or full. */ }
    const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:"application/json"})), a=document.createElement("a"); reportUrlRef.current=url; a.href=url; a.download=`chord-diagram-report-${selected.id}.json`; a.click(); if(reportTimerRef.current!==null)window.clearTimeout(reportTimerRef.current); reportTimerRef.current=window.setTimeout(()=>{URL.revokeObjectURL(url);reportUrlRef.current=null;},1000);
  };
  const startBlind=()=>{if(!comparison)return;const first=Math.random()<.5?0:1;setBlindMap([first,(1-first) as 0|1]);setBlindVote(null);setBlindError("");setBlindPair(blindSignature);onBlindActiveChange(true);};
  const playBlind=async(letter:"A"|"B")=>{if(blindBusy||blindVote||!comparison)return;setBlindBusy(true);setBlindError("");try{const idx=blindMap[letter==="A"?0:1];await onPlayChord(idx===0?selected:comparison);}catch(e){setBlindError(e instanceof Error?e.message:"Audio preview failed. Please retry.");}finally{if(blindTimerRef.current!==null)window.clearTimeout(blindTimerRef.current);blindTimerRef.current=window.setTimeout(()=>{setBlindBusy(false);blindTimerRef.current=null;},2000);}};
  const toggleToday = () => setTodayIds(ids => ids.includes(selected.id) ? ids.filter(id => id !== selected.id) : [...ids, selected.id].slice(-MAX_PINNED));
  const todayEntries = todayIds.map(id => CHORD_BY_ID.get(id)).filter((e): e is ChordLibraryItem => Boolean(e));
  const qualityAudit = useMemo(() => auditChordLibrary(entries), [entries]);
  const selectedValidation = useMemo(() => validateSoundingHarmony(selected, tuning, capo), [selected, tuning, capo]);
  const selectedBassDegree = useMemo(() => inversionBassDegree(selected,tuning,capo,spelling,keySpellingContext), [selected,tuning,capo,spelling,keySpellingContext]);
  useEffect(()=>setCorrectionRows([]),[selected.id,tuning.label,capo]);
  const customIdentity = useMemo(() => identifyChordFromPitchClasses(soundingMidi({ name:"local", frets:customFrets }, tuning, capo).map(n=>n%12)), [customFrets,tuning,capo]);
  const midiNotes = useMemo(() => [...new Set(Object.entries(midiRawCounts).filter(([, count]) => count > 0).map(([note]) => Number(note) % 12))].sort((a,b)=>a-b), [midiRawCounts]);
  const midiIdentity = useMemo(() => identifyChordFromPitchClasses(midiNotes), [midiNotes]);
  const selectedProvenance = provenanceConfidence(selected, override ? "local override" : "curated", selectedValidation);
  const fingerMoves = useMemo(() => comparison ? classifyFingerMovements(selected.chord, comparison.chord) : [], [selected, comparison]);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setFingerRouteReducedMotion(Boolean(media?.matches));
    update(); media?.addEventListener?.("change", update);
    return () => media?.removeEventListener?.("change", update);
  }, []);
  useEffect(() => {
    if (fingerRouteTimerRef.current !== null) window.clearInterval(fingerRouteTimerRef.current);
    fingerRouteTimerRef.current = null; setFingerRoutePlaying(false); setFingerRouteStep(-1);
  }, [selected.id, comparison?.id]);
  useEffect(() => () => { if (fingerRouteTimerRef.current !== null) window.clearInterval(fingerRouteTimerRef.current); }, []);
  useEffect(() => {
    if (!fingerRoutePlaying || fingerRouteReducedMotion || !fingerMoves.length) return;
    fingerRouteTimerRef.current = window.setInterval(() => setFingerRouteStep((current) => {
      if (current >= fingerMoves.length - 1) { if (fingerRouteTimerRef.current !== null) window.clearInterval(fingerRouteTimerRef.current); fingerRouteTimerRef.current = null; setFingerRoutePlaying(false); return current; }
      return current + 1;
    }), 700);
    return () => { if (fingerRouteTimerRef.current !== null) window.clearInterval(fingerRouteTimerRef.current); fingerRouteTimerRef.current = null; };
  }, [fingerRoutePlaying, fingerRouteReducedMotion, fingerMoves.length]);
  const transitionSummary = useMemo(() => {
    const pair = comparison ? `${selected.id}→${comparison.id}` : "";
    const records = transitionLog.filter(event => `${event.fromId}→${event.toId}` === pair);
    const clean = records.filter(x => x.outcome === "clean").length;
    return { records, clean, missed: records.length - clean, rate: records.length ? Math.round(clean / records.length * 100) : null };
  }, [selected, comparison, transitionLog]);
  const appendTransition = (outcome:"clean"|"missed") => {
    if (!comparison) return;
    setTransitionLog(rows => validateTransitionLog([...rows, { id: `transition-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`, fromId:selected.id, toId:comparison.id, outcome, tempo, timestamp:new Date().toISOString() }]));
  };
  const runMaintenanceAudit = () => {
    setCoverageReport(chordLibraryCoverage(entries,tuning,capo));
    const structural = auditChordLibrary(entries).issues.map(issue => ({ entry:CHORD_BY_ID.get(issue.id), kind:"Structural", detail:issue.issue }));
    const validated = entries.map(entry => ({ entry, result:validateSoundingHarmony(entry,tuning,capo) }));
    const theory = validated.filter(row => row.result.status === "invalid").map(row => ({ entry:row.entry, kind:"Theory mismatch", detail:row.result.message }));
    const unverified = validated.filter(row => row.result.status === "unverified").map(({entry}) => ({ entry, kind:"Unverified", detail:`No supported formula for ${entry.quality}.` }));
    setMaintenanceRows([...structural.flatMap(x => x.entry ? [{entry:x.entry,kind:x.kind,detail:x.detail}] : []), ...theory, ...unverified].sort((a,b)=>(a.kind==="Theory mismatch"?0:a.kind==="Structural"?1:2)-(b.kind==="Theory mismatch"?0:b.kind==="Structural"?1:2)).slice(0,100));
  };
  const exportBackup = () => {
    try {
      const history:Record<string,unknown[]> = {};
      for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith("chord-hero-override-history-")){try{history[key]=JSON.parse(localStorage.getItem(key)??"[]");}catch{}}}
      const payload={version:LIBRARY_BACKUP_VERSION,exportedAt:new Date().toISOString(),data:{overrides,history,collections,shapes:localShapes,transitions:transitionLog}};
      const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="chord-library-local-backup.json";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);setBackupStatus("Versioned local backup exported.");
    } catch { setBackupStatus("Export failed; browser storage may be unavailable."); }
  };
  const exportReviewPacket = () => {
    try {
      const packet = buildLocalShapeReviewPacket(localShapes, tuning, capo, { submittedBy: reviewerName, note: reviewNote });
      const url = URL.createObjectURL(new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = "chord-library-local-review-packet.json"; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupStatus(`Attributed review packet exported for ${packet.entries.length} local shape(s); no canonical data was changed.`);
    } catch { setBackupStatus("Review packet export failed; local shapes remain unchanged."); }
  };
  const optimizeSequence = () => {
    const tokens=sequenceText.split(/[\s,]+/).filter(Boolean);
    setSequenceRoutes([]); setPreferredRoute(null); setRoutePlaybackStatus("");
    if(!tokens.length||tokens.length>12){setSequenceResult("Enter between 1 and 12 chord tokens.");return;}
    const groups=tokens.map(token=>{const exact=CHORD_LIBRARY.filter(entry=>entry.chord.name.toLowerCase()===token.toLowerCase());const identity=exact[0];return identity?CHORD_LIBRARY.filter(entry=>entry.root===identity.root&&entry.quality===identity.quality&&(!token.includes("/")||entry.chord.name.toLowerCase()===token.toLowerCase())).slice(0,12):[];});
    const unknown=tokens.filter((_,i)=>!groups[i].length);
    if(unknown.length){setSequenceResult(`Unsupported token(s): ${unknown.join(", ")}. No voicing was silently skipped.`);return;}
    const routes=optimizeProgressionRoutes(groups,tuning,capo); setSequenceRoutes(routes);
    setSequenceResult(routes.length > 1 ? "Two distinct globally low-cost routes are available." : routes.length === 1 ? "One safe route was found; no distinct second route exists for these bounded candidates." : "This sequence is not supported by the six-string optimizer.");
  };
  const playSequenceRoute = (route: ProgressionRoute, label: "A"|"B") => {
    routeTimerRefs.current.forEach(timer=>window.clearTimeout(timer)); routeTimerRefs.current=[];
    if(!route.path.length)return;
    setRoutePlaybackStatus(`Playing route ${label} at ${routeTempo} BPM with one strum per beat.`);
    void onPlayChord(route.path[0]).catch(()=>setRoutePlaybackStatus(`Route ${label} audio could not start.`));
    const beatMs=60_000/routeTempo;
    route.path.slice(1).forEach((entry,index)=>routeTimerRefs.current.push(window.setTimeout(()=>{void onPlayChord(entry).catch(()=>setRoutePlaybackStatus(`Route ${label} playback stopped after an audio error.`));},beatMs*(index+1))));
  };
  const importReviewPacket = async (file: File) => {
    if(file.size>256000){setBackupStatus("Review packet exceeds the 256 KB limit.");return;}
    try {
      const result=importLocalShapeReviewPacket(JSON.parse(await file.text()),pendingShapeReviews);
      if(!result.ok){setBackupStatus(result.error);return;}
      setPendingShapeReviews(result.data);
      setBackupStatus(`${result.importedCount} shape review${result.importedCount===1?"":"s"} added to the local pending queue${result.attributionNote?`; submitter note: ${result.attributionNote}`:""}. Canonical library data was not changed.`);
    } catch { setBackupStatus("Invalid review packet JSON; the pending queue was not changed."); }
  };
  const recordReview = (reviewId:string,decision:HumanReviewDecision) => {
    if(!reviewerName.trim()){setBackupStatus("Enter a reviewer name before recording a human decision.");return;}
    setPendingShapeReviews(queue=>recordHumanShapeReview(queue,reviewId,decision,reviewerName,reviewNote));
    setBackupStatus(`Human review decision recorded locally as ${decision}; no canonical shape was promoted.`);
  };
  const acceptBackup = (replace:boolean) => {
    const validated=validateLibraryBackup(pendingBackup);
    if(!validated.ok){setBackupStatus(validated.error);setPendingBackup(null);return;}
    const incoming=validated.data;
    const safeOverrides=validateChordOverrides(incoming.overrides);
    if(replace){onImportOverrides(safeOverrides);setCollections(validateChordCollections(incoming.collections));setLocalShapes(validateLocalChordShapes(incoming.shapes));setTransitionLog(validateTransitionLog(incoming.transitions));}
    else {
      const merged={...safeOverrides,...overrides};onImportOverrides(merged);
      const incomingCollections=validateChordCollections(incoming.collections);setCollections(current=>validateChordCollections([...current,...incomingCollections.filter(x=>!current.some(c=>c.id===x.id))]));
      setLocalShapes(current=>validateLocalChordShapes([...current,...validateLocalChordShapes(incoming.shapes).filter(x=>!current.some(c=>c.id===x.id))]));
      setTransitionLog(current=>validateTransitionLog([...current,...validateTransitionLog(incoming.transitions).filter(x=>!current.some(c=>c.id===x.id))]));
    }
    if(incoming.history&&typeof incoming.history==="object")for(const [key,value] of Object.entries(incoming.history as Record<string,unknown>)){if(!key.startsWith("chord-hero-override-history-")||!Array.isArray(value)||(!replace&&localStorage.getItem(key)!==null))continue;const id=key.slice("chord-hero-override-history-".length);const safe=value.flatMap(item=>{const entry=validateChordOverrides({[id]:item})[id];return entry?[entry]:[]}).slice(-10);try{localStorage.setItem(key,JSON.stringify(safe));}catch{}}
    setBackupStatus(replace?"Imported data replaced conflicting local records. Keep local backup separately if needed.":"Imported data merged; conflicting local records were retained.");setPendingBackup(null);
  };
  const saveCustomShape = () => {
    const id=`local-manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;
    const chord={name:`${customRoot}${qualitySuffix[customQuality]??""} · manual`,frets:[...customFrets],fingers:Array(6).fill(null) as Array<1|2|3|4|null>};
    setLocalShapes(rows=>validateLocalChordShapes([...rows,{id,chord,root:customRoot,quality:customQuality,inversion:"standard",provenance:"manual",createdAt:new Date().toISOString()}]));
  };
  const connectCustomMidi = async () => {
    const api = navigator as Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> };
    if (!api.requestMIDIAccess) { setMidiStatus("Web MIDI is unavailable in this browser."); return; }
    try {
      midiCleanup.current?.();
      const access = await api.requestMIDIAccess();
      const handler = (event: MIDIMessageEvent) => {
        if (!event.data) return;
        const [status, note, velocity] = event.data;
        if (!Number.isInteger(note) || note < 0 || note > 127) return;
        const on = (status & 0xf0) === 0x90 && velocity > 0;
        const off = (status & 0xf0) === 0x80 || ((status & 0xf0) === 0x90 && velocity === 0);
        if (on) setMidiRawCounts(old => ({ ...old, [note]: Math.min(32, (old[note] ?? 0) + 1) }));
        else if (off) setMidiRawCounts(old => {
          const count = old[note] ?? 0;
          if (count <= 1) { const next = { ...old }; delete next[note]; return next; }
          return { ...old, [note]: count - 1 };
        });
      };
      let inputCount = 0;
      access.inputs.forEach(input => { input.onmidimessage = handler; inputCount += 1; });
      midiCleanup.current = () => access.inputs.forEach(input => { input.onmidimessage = null; });
      setCustomMidiEnabled(true);
      setMidiStatus(`${inputCount} MIDI input${inputCount === 1 ? "" : "s"} connected. Octave-specific note counts are tracked locally.`);
    } catch { setMidiStatus("MIDI permission was not granted."); }
  };
  const selectedPractice = stats[selected.id];
  const voicingScore = useMemo(() => scoreVoicing(selected, handSpanCm, scaleLengthInches, action, comparison ? 100 - scoreTransition(selected.chord, comparison.chord).score : undefined, tuning.semitoneOffsets, capo, selectedPractice ? { reps:selectedPractice.reps??0, misses:selectedPractice.misses??0, clean:Math.max(0,(selectedPractice.reps??0)-(selectedPractice.misses??0)) } : undefined), [selected, handSpanCm, scaleLengthInches, action, comparison, tuning, capo, selectedPractice]);
  const displayChordName = (entry:ChordLibraryItem) => actualChordName(entry,tuning,capo,spelling,keySpellingContext);
  const spellAuditNote=(note:string)=>{const notePitch:Record<string,number>={C:0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,F:5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11};return notePitch[note]===undefined?note:spellChordPitch(selected,notePitch[note]);};
  const progressSnapshot = useMemo(() => {
    const rows = Object.entries(stats);
    const finite = (value: number | undefined) => Number.isFinite(value) ? Math.max(0, value!) : 0;
    const totalReps = rows.reduce((sum, [, value]) => sum + finite(value.reps), 0);
    const totalSeconds = rows.reduce((sum, [, value]) => sum + finite(value.seconds), 0);
    const due = rows.filter(([, value]) => value.nextReviewAt && Date.parse(value.nextReviewAt) <= Date.now()).length;
    const ranked = rows.flatMap(([id, value]) => {
      const entry = CHORD_BY_ID.get(id);
      if (!entry) return [];
      const score = Math.max(0, Math.min(100, Math.round(finite(value.strength) * 10 + finite(value.reps) * 3 - finite(value.misses) * 8)));
      return [{ entry, score }];
    });
    const families = new Map<string, { total: number; count: number }>();
    ranked.forEach(({ entry, score }) => { const family = families.get(entry.quality) ?? { total: 0, count: 0 }; family.total += score; family.count++; families.set(entry.quality, family); });
    const familyRanks = [...families].map(([quality, value]) => ({ quality, score: Math.round(value.total / value.count), count: value.count })).sort((a, b) => a.score - b.score);
    return { totalReps, totalSeconds, due, strong: [...ranked].sort((a, b) => b.score - a.score).slice(0, 3), weak: [...ranked].sort((a, b) => a.score - b.score).slice(0, 3), strongFamilies: [...familyRanks].reverse().slice(0, 3), weakFamilies: familyRanks.slice(0, 3) };
  }, [stats]);
  useEffect(() => { setPlacementStep(0); }, [selected.id]);
  const placement = steps[placementStep];
  return <section className="chord-lab" aria-labelledby="chord-lab-title">
    <div className="library-section-heading"><div><span className="label">Focused tools</span><h3 id="chord-lab-title">Chord lab</h3></div><button className={`btn ${todayIds.includes(selected.id) ? "primary" : "ghost"}`} type="button" onClick={toggleToday} aria-pressed={todayIds.includes(selected.id)}>{todayIds.includes(selected.id) ? "Unpin today" : "Pin for today"}</button></div>
    {!blindActive?<p role="status" aria-live="polite">{selectionNotice}</p>:null}
    <details className="chord-lab-panel-settings"><summary>Arrange Lab panels</summary><div>{panelOrder.map((id,i)=><span key={id}><button type="button" className="btn ghost" aria-label={`Move ${panelLabel(id)} up`} disabled={i===0} onClick={()=>movePanel(id,-1)}>↑</button><button type="button" className="btn ghost" aria-label={`Move ${panelLabel(id)} down`} disabled={i===panelOrder.length-1} onClick={()=>movePanel(id,1)}>↓</button><label><input type="checkbox" checked={!hiddenPanels.includes(id)} onChange={()=>setPanelHidden(id)}/>{panelLabel(id)}</label></span>)}<button type="button" className="btn" onClick={()=>{setPanelOrder(PANEL_IDS);setHiddenPanels([]);}}>Reset panels</button></div></details>
    <div className="chord-lab-grid">{(() => { const panels = Children.toArray([
      <article><h4>Voicing intent</h4><strong>{voicingIntent(selected, tuning, capo, spelling, keySpellingContext).name}</strong><p>{voicingIntent(selected, tuning, capo, spelling, keySpellingContext).reason}</p></article>,
      <article><h4>Alternate tuning</h4><p>{equivalent ? `Exact sounding pitch-class match in ${tuning.label}:` : `No exact library shape match in ${tuning.label}.`}</p>{equivalent && <button className="inline-link" type="button" onClick={() => onSelect(equivalent)}>{equivalent.chord.name} · {equivalent.position}</button>}</article>,
      <article><h4>Chord-tone ear check</h4><div className="chip-row">{toneRows.map(t => <button key={t.label} className="chip" type="button" disabled={t.midi === undefined} onClick={() => t.midi !== undefined && onPlay(t.midi)}>{t.label}: {spellAuditNote(t.pitch)}{t.midi === undefined ? " (not voiced)" : ""}</button>)}</div><p>Required chord tones and optional color tones are labeled separately. Unvoiced tones are disabled.</p></article>,
      <article><h4>Slow placement</h4><button className="btn ghost" type="button" aria-expanded={placing} onClick={() => setPlacing(v => !v)}>{placing ? "Hide steps" : "Show numbered steps"}</button>{placing && <><p aria-live="polite">{placement ? `Step ${placementStep + 1} of ${steps.length}: place finger ${placement.finger ?? "comfortably"} on string ${placement.string}, fret ${placement.fret}.` : "No fretted fingers in this shape; refer to the chord chart for open and muted strings."}</p><div className="chord-placement-current" aria-label="Current finger placement">{placement ? `Finger ${placement.finger ?? "?"} · String ${placement.string} · Fret ${placement.fret}` : "Open / muted voicing"}</div><div className="chip-row"><button className="btn" type="button" disabled={placementStep <= 0} onClick={() => setPlacementStep(i => Math.max(0, i - 1))}>Previous</button><button className="btn primary" type="button" disabled={!placement || placementStep >= steps.length - 1} onClick={() => setPlacementStep(i => Math.min(steps.length - 1, i + 1))}>Next step</button></div><ol>{steps.map((step, i) => <li key={`${step.string}-${step.fret}`} className={placementStep === i ? "current" : ""}>{`String ${step.string}, fret ${step.fret}${step.finger ? `, finger ${step.finger}` : ""}`}</li>)}</ol></>}</article>,
      <article><h4>Common-transition estimate</h4><p>Heuristic estimate, not observed user data. Key/mode affect harmonic fit; tempo adjusts movement cost; genre applies different shape biases.</p><div className="chip-row"><label>Genre <select value={genre} onChange={e => setGenre(e.target.value)}><option>Pop</option><option>Rock</option><option>Folk</option><option>Jazz</option></select></label><span>Key: {harmonyKey} {mode}</span><label>Tempo <input aria-label="Tempo BPM" type="number" min="40" max="220" value={tempo} onChange={e => setTempo(Math.max(40, Math.min(220, Number(e.target.value) || 40)))} /></label></div><div className="chord-lab-heatmap" role="group" aria-label={`Estimated transitions from ${selected.chord.name} in ${harmonyKey} ${mode}, ${genre}, ${tempo} BPM`}>{transitions.map(x => <button type="button" key={x.entry.id} onClick={() => onSelect(x.entry)} title={`${x.score} modeled fit`} style={{ backgroundColor: `rgba(51, 112, 78, ${0.12 + Math.max(0, Math.min(100, x.score)) / 130})` }}><strong>{selected.chord.name} → {x.entry.chord.name}</strong><span>{x.score} · {x.entry.position}</span></button>)}</div></article>,
      <article><h4>Functional alternatives</h4><p>Validated same-family substitutes in {harmonyKey} {mode}; color-only changes are excluded.</p>{substitutions.length ? substitutions.map(({ entry, role, reason, difficulty, transition }) => <button className="library-transition-row" type="button" key={entry.id} onClick={() => onSelect(entry)}><span><strong>{entry.chord.name} · {role}</strong><small>{reason}</small><small>Tradeoff: {difficulty}; shape-transition cost {transition}/100.</small></span></button>) : <p>No playable same-family alternatives are in the library for this function.</p>}</article>,
      <article><h4>Fret-position filter</h4><div className="chip-row"><label>Min <input aria-label="Minimum fret" type="number" min="0" max="24" value={minFret} onChange={e => setMinFret(e.target.value)} /></label><label>Max <input aria-label="Maximum fret" type="number" min="0" max="24" value={maxFret} onChange={e => setMaxFret(e.target.value)} /></label><button className="btn ghost" type="button" onClick={() => { setMinFret(""); setMaxFret(""); }}>Clear</button></div><p>Open strings remain included at every bound; open-only shapes are retained.</p>{minFret && maxFret && Number(minFret) > Number(maxFret) ? <p role="status">Minimum exceeds maximum. Clear or adjust the bounds.</p> : minFret || maxFret ? visibleByFret.length ? <><p>Up to 12 matching library shapes:</p>{visibleByFret.map(e => <button className="library-transition-row" type="button" key={e.id} onClick={() => onSelect(e)}><span>{e.chord.name} · {e.position}</span><small>{e.chord.frets.some(f => f > 0) ? `Frets ${e.chord.frets.filter(f => f > 0).join(", ")}` : "Open-only shape"}</small></button>)}</> : <p role="status">No chord shapes match these fret bounds.</p> : <p>Set either bound to browse matching shapes.</p>}</article>,
      <article><h4>Voice-leading path</h4>{comparison ? <><p>Actual per-string pitches in {tuning.label}, capo {capo}; muted strings remain in place:</p><ol>{voiceLeading(selected, comparison, tuning, capo, spelling, keySpellingContext).map((line, i) => <li key={i}>{line}</li>)}</ol></> : <p>Select a comparison voicing in Compare to see actual notes.</p>}</article>,
      <article><h4>Review queue</h4><p>Practice-confidence estimate is bounded 0–100 and combines repetitions, strength, and logged misses.</p>{reviews.map(({ entry, reason, confidence }) => <button className="library-transition-row" type="button" key={entry.id} onClick={() => onSelect(entry)}><span>{entry.chord.name} · {entry.position}</span><small>{confidence}/100 confidence estimate · {reason}</small></button>)}</article>,
      <article><h4>Sounding identity & completeness</h4><p>{sounding.supported ? `Sounds as ${displayChordName(selected)} · ${tuning.label}, capo ${capo}.` : "Unsupported string count; six-string pitch analysis was not applied."}</p><p>Lowest sounding note: {selectedBassDegree.label}. The bass degree is calculated from actual pitch, tuning, capo, and spelling preference.</p>{audit.supported ? <p>Essential {audit.expected.map(spellAuditNote).join(" · ")} | actual {audit.actual.map(spellAuditNote).join(" · ") || "no notes"} | missing essential {audit.missing.map(spellAuditNote).join(" · ") || "none"} | omitted optional colors {audit.optionalMissing.map(spellAuditNote).join(" · ") || "none"} | doubled {audit.doubled.map(spellAuditNote).join(" · ") || "none"}.</p> : <p>Formula or voicing is unsupported; no completeness claim made.</p>}{selectedValidation.status === "invalid" ? <><p>Chart issue locations: {selectedValidation.stringIssues?.map(issue=>`string ${issue.string}, fret ${issue.fret} (${spellAuditNote(issue.note)})`).join("; ") || selectedValidation.message}</p><button className="btn" type="button" onClick={()=>setCorrectionRows(suggestVoicingCorrections(selected,tuning,capo))}>Suggest nearby fret or mute corrections</button>{correctionRows.length ? <ul aria-label="Suggested nearby chart corrections">{correctionRows.map(item=><li key={item.frets.join(",")}>{item.change} · {item.frets.map(f=>f<0?"X":f===0?"O":f).join(" ")}</li>)}</ul> : null}</> : null}
        <label>Report category <select value={reportCategory} onChange={e=>setReportCategory(e.target.value)}><option>Diagram issue</option><option>Spelling / chord name</option><option>Unplayable fingering</option><option>Missing tone</option><option>Other</option></select></label><label>Note (required) <textarea maxLength={2000} value={reportNote} onChange={e=>setReportNote(e.target.value)} /></label><button className="btn" type="button" disabled={!reportNote.trim()} onClick={report}>Save local draft and export JSON</button><small>Draft is stored on this device and exported; nothing is submitted.</small>
      </article>,
      <article><h4>Bass / melody pitch lock</h4><p>Filters six-string shapes by the lowest and highest actual MIDI pitches, including tuning and capo.</p><div className="chip-row"><label>Lock bass<select value={bassLock ?? ""} onChange={e=>setBassLock(e.target.value===""?null:Number(e.target.value))}><option value="">Any</option>{Array.from({length:12},(_,i)=><option key={i} value={i}>{["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"][i]}</option>)}</select></label><label>Lock melody<select value={melodyLock ?? ""} onChange={e=>setMelodyLock(e.target.value===""?null:Number(e.target.value))}><option value="">Any</option>{Array.from({length:12},(_,i)=><option key={i} value={i}>{["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"][i]}</option>)}</select></label></div>{pitchMatches.length?pitchMatches.map(entry=><button className="library-transition-row" key={entry.id} type="button" onClick={()=>onSelect(entry)}>{entry.chord.name} · {entry.position}</button>):<p role="status">No six-string voicings match these pitch locks.</p>}</article>,
      <article><h4>Progression-wide route A/B</h4><p>Enter up to 12 exact chord names. The bounded optimizer compares up to 12 candidates per identity and returns two distinct low-cost routes only when both genuinely exist.</p><label>Shape sequence <input value={sequenceText} maxLength={240} onChange={e=>setSequenceText(e.target.value)} placeholder="C Am F G" /></label><label>Shared playback tempo <input type="number" min="30" max="240" value={routeTempo} onChange={e=>setRouteTempo(Math.max(30,Math.min(240,Number(e.target.value)||90)))}/> BPM</label><button className="btn" type="button" onClick={optimizeSequence}>Compare optimized routes</button><p role="status" aria-live="polite">{sequenceResult}</p>{sequenceRoutes.map((route,routeIndex)=>{const label=routeIndex===0?"A":"B";return <section key={label} className="library-transition-card"><h5>Route {label} · transition cost {route.total.toFixed(2)}</h5><div className="chip-row"><button className="btn primary" type="button" onClick={()=>playSequenceRoute(route,label)}>Play route {label}</button><button className="btn" type="button" aria-pressed={preferredRoute===label} onClick={()=>setPreferredRoute(label)}>Prefer route {label}</button></div>{route.path.map((entry,index)=><div className="library-transition-row" key={`${label}-${index}-${entry.id}`}><strong>{index+1}. {actualChordName(entry,tuning,capo,spelling,keySpellingContext)} · {entry.position}</strong><ChordDiagram chord={entry.chord}/><small>Frets {entry.chord.frets.map(f=>f<0?"X":f===0?"O":f).join(" ")}</small><button className="btn" type="button" onClick={()=>onSelect(entry)}>Select this voicing</button></div>)}</section>;})}{preferredRoute?<p>Preferred route: <strong>{preferredRoute}</strong>. This preference stays in the current session.</p>:null}<p role="status" aria-live="polite">{routePlaybackStatus}</p><small>Both previews use the same tempo and one strummed chord per beat. Playback starts only from a route button.</small></article>,
      <article key="blind"><h4>Blind A/B listening</h4><p>Compare the selected and comparison voicings with the same strum pattern. Names stay hidden here until you record a preference. Audio starts only after your click.</p>{comparison?<><button className="btn" type="button" onClick={startBlind}>Start randomized trial</button>{blindActive&&<><div className="chip-row"><button className="btn" disabled={blindBusy||Boolean(blindVote)} onClick={()=>void playBlind("A")}>Play A</button><button className="btn" disabled={blindBusy||Boolean(blindVote)} onClick={()=>void playBlind("B")}>Play B</button></div><div className="chip-row"><button className="btn" disabled={blindBusy||Boolean(blindVote)} onClick={()=>setBlindVote("A")}>Prefer A</button><button className="btn" disabled={blindBusy||Boolean(blindVote)} onClick={()=>setBlindVote("B")}>Prefer B</button></div>{blindError&&<p role="alert">{blindError}</p>}{blindVote&&<><p role="status">Preference recorded: {blindVote}.</p><div className="chip-row">{(["A","B"] as const).map(letter=>{const entry=blindMap[letter==="A"?0:1]===0?selected:comparison;return <article key={letter}><h5>{letter}: {displayChordName(entry)} · {entry.position}</h5><p>Difficulty: {entry.difficultyTags.join(", ")||"Unrated"}</p><ChordDiagram chord={entry.chord}/><button className="btn" type="button" onClick={()=>onSelect(entry)}>Select {letter} voicing</button></article>;})}</div><button className="btn" type="button" onClick={()=>onSelect(blindVote==="A"?(blindMap[0]===0?selected:comparison):(blindMap[1]===0?selected:comparison))}>Select preferred voicing</button></> }<button className="btn ghost" onClick={()=>onBlindActiveChange(false)}>Exit trial</button></>}</>:<p>Select a comparison voicing first.</p>}</article>,
      <article><h4>Mark intentional omissions</h4><p>Only mark a formula tone when its absence from this voicing is intentional. Unmarked missing tones remain audit findings.</p>{audit.expected.map((tone,index)=><label key={tone}><input type="checkbox" checked={intentionalOmissions.includes(index)} disabled={!(audit.missing as string[]).includes(tone)&&!intentionalOmissions.includes(index)} onChange={()=>setIntentionalOmissions(old=>old.includes(index)?old.filter(i=>i!==index):[...old,index])}/>{tone}{intentionalOmissions.includes(index)?" (marked intentional)":(audit.missing as string[]).includes(tone)?" (not voiced)":" (present)"}</label>)}</article>,
      <article><h4>Substitution tone tradeoffs</h4><p>Tone changes do not automatically imply tension; melody, voicing, and musical context matter.</p><label>Melody pitch class<select value={melodyTone??""} onChange={e=>setMelodyTone(e.target.value===""?null:Number(e.target.value))}><option value="">No melody selected</option>{Array.from({length:12},(_,i)=><option key={i} value={i}>{spellPitchClass(i,spelling,keySpellingContext)}</option>)}</select></label>{substitutions.slice(0,4).map(({entry,role})=>{const from=new Set<number>(soundingSummary(selected,tuning,capo,spelling,keySpellingContext).midi.map(n=>n%12));const to=new Set<number>(soundingSummary(entry,tuning,capo,spelling,keySpellingContext).midi.map(n=>n%12));const shared=[...from].filter(n=>to.has(n));const lost=[...from].filter(n=>!to.has(n));const added=[...to].filter(n=>!from.has(n));return (<button key={entry.id} className="library-transition-row" type="button" onClick={()=>onSelect(entry)}><strong>{displayChordName(entry)} · {role}</strong><small>Shared {shared.map(n=>spellPitchClass(n,spelling,keySpellingContext)).join(" ")||"none"}; lost {lost.map(n=>spellPitchClass(n,spelling,keySpellingContext)).join(" ")||"none"}; added {added.map(n=>spellPitchClass(n,spelling,keySpellingContext)).join(" ")||"none"}.</small>{melodyTone!==null&&<small>Melody {spellPitchClass(melodyTone,spelling,keySpellingContext)} is {to.has(melodyTone)?"retained":"lost"}; possible color/tension change is context-dependent.</small>}</button>);})}</article>,
      <article><h4>Local chord-data editor</h4><p>Edits apply only to this browser profile. Chart preview reflects the draft before saving.</p><div className="chord-editor-fields">{draftFrets.map((fret,index)=><label key={index}>String {6-index} fret<input aria-label={`String ${6-index} fret`} type="number" min="-1" max="24" value={fret} onChange={e=>setDraftFrets(old=>old.map((n,i)=>i===index?Math.max(-1,Math.min(24,Number(e.target.value)||0)):n))}/><select aria-label={`String ${6-index} finger`} value={draftFingers[index]??""} onChange={e=>setDraftFingers(old=>old.map((n,i)=>i===index?(e.target.value?Number(e.target.value) as 1|2|3|4:null):n))}><option value="">No finger</option><option value="1">Finger 1</option><option value="2">Finger 2</option><option value="3">Finger 3</option><option value="4">Finger 4</option></select></label>)}</div><div className="chord-editor-fields"><label>Root<select value={draftRoot} onChange={e=>{setDraftRoot(e.target.value);setDraftLabel(`${e.target.value}${qualitySuffix[draftQuality]??""}`)}}>{[...new Set(CHORD_LIBRARY.map(e=>e.root))].map(n=><option key={n}>{n}</option>)}</select></label><label>Quality<select value={draftQuality} onChange={e=>{setDraftQuality(e.target.value);setDraftLabel(`${draftRoot}${qualitySuffix[e.target.value]??""}`)}}>{[...new Set(CHORD_LIBRARY.map(e=>e.quality))].map(q=><option key={q}>{q}</option>)}</select></label><label>Inversion<select value={draftInversion} onChange={e=>setDraftInversion(e.target.value as "standard"|"inverted")}><option value="standard">Root position</option><option value="inverted">Inverted</option></select></label><label>Chart display label<input aria-label="Chord chart display label" maxLength={48} pattern="[A-Za-z0-9#b/()+\-°♭♯ ]+" value={draftLabel} onChange={e=>setDraftLabel(e.target.value)} /></label></div><ChordDiagram chord={{...selected.chord,name:draftLabel||"Chord draft",frets:draftFrets,fingers:draftFingers}}/><button className="btn primary" type="button" disabled={!draftLabel.trim()||draftLabel.trim().length>48||!/^[A-Za-z0-9#b/()+\-°♭♯\s]{1,48}$/.test(draftLabel.trim())} onClick={()=>{const record:ChordOverride={chord:{...selected.chord,name:draftLabel.trim(),frets:draftFrets,fingers:draftFingers},displayLabel:draftLabel.trim(),root:draftRoot,quality:draftQuality,inversion:draftInversion,updatedAt:new Date().toISOString()};try{const key=`chord-hero-override-history-${selected.id}`;const old=JSON.parse(localStorage.getItem(key)??"[]");const next=[...(Array.isArray(old)?old:[]),{...record}].slice(-10);localStorage.setItem(key,JSON.stringify(next));setOverrideHistory(next);}catch{}onSaveOverride(record);}}>Save local override</button>{override&&<button className="btn" type="button" onClick={onClearOverride}>Restore library original</button>}<details><summary>Saved local edit history ({overrideHistory.length})</summary>{overrideHistory.map((item,index)=><button key={`${item.updatedAt}-${index}`} className="library-transition-row" type="button" onClick={()=>{setDraftFrets(item.chord.frets);setDraftFingers(item.chord.fingers??Array(6).fill(null));setDraftRoot(item.root);setDraftQuality(item.quality);setDraftInversion(item.inversion);setDraftLabel(item.displayLabel);onSaveOverride(item);}}>Restore saved version · {new Date(item.updatedAt).toLocaleString()}</button>)}</details></article>,
      <article><h4>Voicing recommendation score: {voicingScore.score}/100</h4><p>Transparent estimates for comparison, not a judgment of ergonomic safety.</p><ul>{voicingScore.reasons.map(reason=><li key={reason}>{reason}</li>)}</ul><p>Setup fit uses hand span ({handSpanCm} cm), {scaleLengthInches} in scale length, {action} action, tuning {tuning.label}, and capo {capo}. Personal comfort varies.</p></article>,
      <article><h4>My chord collections</h4><label>Collection name<input maxLength={48} value={collectionName} onChange={e=>setCollectionName(e.target.value)} /></label><button className="btn" type="button" disabled={!collectionName.trim()} onClick={()=>{const id=`collection-${Date.now().toString(36)}`;setCollections(c=>validateChordCollections([...c,{id,name:collectionName.trim(),chordIds:[selected.id],updatedAt:new Date().toISOString()}]));setActiveCollectionId(id);setCollectionName("");}}>Create collection with selected chord</button>{collections.map(collection=><div className="library-transition-row" key={collection.id}><button className="inline-link" type="button" onClick={()=>setActiveCollectionId(collection.id)}>{collection.name} · {collection.chordIds.length} chords</button><button type="button" className="btn" onClick={()=>setCollections(c=>c.map(x=>x.id===collection.id?{...x,chordIds:[...new Set([...x.chordIds,selected.id])].slice(0,100),updatedAt:new Date().toISOString()}:x))}>Add selected</button><button type="button" className="btn" onClick={()=>setCollections(c=>c.map(x=>x.id===collection.id?{...x,chordIds:x.chordIds.filter(id=>id!==selected.id)}:x))}>Remove selected</button><button type="button" className="btn" onClick={()=>{const name=window.prompt("Rename collection",collection.name);if(name?.trim())setCollections(c=>c.map(x=>x.id===collection.id?{...x,name:name.trim().slice(0,48)}:x));}}>Rename</button><button type="button" className="btn" onClick={()=>setCollections(c=>c.filter(x=>x.id!==collection.id))}>Delete</button></div>)}{collections.find(c=>c.id===activeCollectionId)?.chordIds.map(id=>CHORD_LIBRARY.find(e=>e.id===id)).filter((e):e is ChordLibraryItem=>Boolean(e)).map(entry=><button className="library-transition-row" type="button" key={entry.id} onClick={()=>onSelect(entry)}>{entry.chord.name} · {entry.position}</button>)}</article>,
      <article><h4>Practice progress snapshot</h4><p>{progressSnapshot.totalReps} logged repetitions · {Math.round(progressSnapshot.totalSeconds/60)} practice minutes · {progressSnapshot.due} reviews due.</p><strong>Strongest chord families</strong>{progressSnapshot.strongFamilies.map(f=><p key={`strong-${f.quality}`}>{f.quality} · estimate {f.score}/100 across {f.count} shapes</p>)}<strong>Families to reinforce</strong>{progressSnapshot.weakFamilies.map(f=><p key={`weak-${f.quality}`}>{f.quality} · estimate {f.score}/100 across {f.count} shapes</p>)}<strong>Strongest individual voicings</strong>{progressSnapshot.strong.map(x=><button key={x.entry.id} className="library-transition-row" type="button" onClick={()=>onSelect(x.entry)}>{x.entry.chord.name} · estimate {x.score}</button>)}<strong>Voicings to review</strong>{progressSnapshot.weak.map(x=><button key={x.entry.id} className="library-transition-row" type="button" onClick={()=>onSelect(x.entry)}>{x.entry.chord.name} · estimate {x.score}</button>)}<small>Transition reliability is not tracked because this profile has no per-transition practice logs.</small></article>,
      <article><h4>Library data quality · {qualityAudit.scanned} records scanned</h4><p>Structural checks only. They do not assert that the voicing contains every formula tone.</p><p>{qualityAudit.issues.length} data flags across {qualityAudit.categories.length} categories: {qualityAudit.categories.join(", ")||"none found"}.</p>{qualityAudit.issues.slice(0,40).map((issue,index)=><button className="library-transition-row" type="button" key={`${issue.id}-${index}`} onClick={()=>{const entry=CHORD_LIBRARY.find(e=>e.id===issue.id);if(entry)onSelect(entry);}}>{issue.name} · {issue.issue}</button>)}</article>,
      <article><h4>Data maintenance queue</h4><p>Run expanded checks only when requested. Findings are prioritized as mismatches, structural issues, then unverified formulas; unverified is not treated as invalid.</p><button className="btn" type="button" onClick={runMaintenanceAudit}>Run theory and structure checks</button><button className="btn" type="button" onClick={()=>{const report=buildChordQualityReport(entries,tuning,capo);const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));const link=document.createElement("a");link.href=url;link.download="chord-library-quality-report.json";link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Export JSON quality report</button><p role="status">{maintenanceRows.length} actionable rows loaded{maintenanceRows.length===100?" (capped at 100)":""}.</p>{coverageReport?<p>Coverage summary: {coverageReport.scanned} scanned · {coverageReport.roots} roots · {coverageReport.qualities.length} qualities · {coverageReport.cells.filter(cell=>cell.count>0).length} populated root/quality cells · {coverageReport.cells.reduce((sum,cell)=>sum+cell.count,0)} voicings.</p>:null}{maintenanceRows.slice(0,40).map((row,index)=><button className="library-transition-row" type="button" key={`${row.entry.id}-${index}`} onClick={()=>onSelect(row.entry)}><strong>{row.kind} · {row.entry.chord.name}</strong><small>{row.detail}</small></button>)}</article>,
      <article><h4>Provenance and confidence</h4><strong>{selectedProvenance.label} · {selectedProvenance.score}/100 heuristic confidence</strong><p>{selectedProvenance.explanation}</p><p>Sounding-note check: <strong>{selectedValidation.status}</strong> · {selectedValidation.message}</p><small>Confidence is a transparent local estimate, not a certainty score or expert endorsement.</small></article>,
      <article><h4>Observed transition practice</h4><p>Selected pair: {comparison ? `${selected.chord.name} → ${comparison.chord.name}` : "choose a comparison voicing first"}. These events do not modify per-chord repetition totals.</p>{comparison&&<><label>Practice tempo BPM <input type="number" min="30" max="300" value={tempo} onChange={e=>setTempo(Math.max(30,Math.min(300,Number(e.target.value)||30)))}/></label><div className="chip-row"><button className="btn primary" type="button" onClick={()=>appendTransition("clean")}>Log clean change</button><button className="btn" type="button" onClick={()=>appendTransition("missed")}>Log missed change</button></div><p>{transitionSummary.records.length} observed attempts · {transitionSummary.clean} clean · {transitionSummary.missed} missed{transitionSummary.rate===null?"":` · ${transitionSummary.rate}% success`}.</p></>}{transitionLog.length>0&&<button className="btn ghost" type="button" onClick={()=>setTransitionLog([])}>Clear transition log</button>}</article>,
      <article><h4>Finger movement inspector</h4><p>Movement labels compare the selected and comparison finger assignments. They describe chart changes, not a camera-tracked hand motion.</p>{comparison?<><FingerPathDiagram from={selected} to={comparison} moves={fingerMoves}/><div className="chip-row" aria-label="Finger movement text summary">{fingerMoves.map(move=><span className={`chip finger-movement-${move.state.replace(/\s/g,"-")}`} key={move.string}>String {move.string}: {move.state} · {move.fromFret<0?"mute":`fret ${move.fromFret}`} → {move.toFret<0?"mute":`fret ${move.toFret}`} {move.fromFinger||move.toFinger?`(finger ${move.fromFinger??"—"} → ${move.toFinger??"—"})`:""}</span>)}</div></>:<p>Select a comparison voicing to inspect held, moving, lifting, and re-fretting fingers.</p>}</article>,
      <article>
        <h4>Custom fretboard / MIDI chord entry</h4>
        <p>Choose each string’s fret or mute. Nothing is requested from MIDI until you press Connect MIDI.</p>
        <div className="custom-fretboard-entry">{customFrets.map((fret,string)=><div key={string}><strong>String {6-string}</strong><button className="btn ghost" type="button" aria-pressed={fret===-1} onClick={()=>setCustomFrets(old=>old.map((n,i)=>i===string?-1:n))}>Mute</button><div className="chip-row">{Array.from({length:13},(_,f)=><button key={f} className={`btn ${fret===f?"primary":"ghost"}`} type="button" aria-label={`String ${6-string}, fret ${f}`} aria-pressed={fret===f} onClick={()=>setCustomFrets(old=>old.map((n,i)=>i===string?f:n))}>{f}</button>)}</div></div>)}</div>
        <label>Chord root<select value={customRoot} onChange={e=>setCustomRoot(e.target.value)}>{["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"].map(n=><option key={n}>{n}</option>)}</select></label>
        <label>Quality<select value={customQuality} onChange={e=>setCustomQuality(e.target.value)}>{Object.keys(qualitySuffix).map(q=><option key={q}>{q}</option>)}</select></label>
        <ChordDiagram chord={{name:`${customRoot}${qualitySuffix[customQuality]??""} · draft`,frets:customFrets,fingers:Array(6).fill(null)}}/>
        <button className="btn primary" type="button" disabled={customFrets.filter(f=>f>=0).length<3} onClick={saveCustomShape}>Save as local manual shape</button>
        <button className="btn" type="button" onClick={()=>void connectCustomMidi()}>{customMidiEnabled?"Reconnect MIDI":"Connect MIDI input"}</button>
        <p role="status">{midiStatus} {midiNotes.length?`Held notes: ${midiNotes.map(n=>spellPitchClass(n,spelling,keySpellingContext)).join(", ")}.`:""} {midiIdentity?`Recognized chord: ${midiIdentity.root} ${midiIdentity.quality}.`:"No unambiguous chord template match yet."}</p>
        <button className="btn ghost" type="button" onClick={()=>setMidiRawCounts({})}>Clear MIDI notes</button>
        <p>Fretboard pitch-set match: {customIdentity?`${customIdentity.root} ${customIdentity.quality}`:"not uniquely identifiable from the current shape"}. Editable label: {customRoot}{qualitySuffix[customQuality]??""}. Verify before relying on it.</p>
        <div className="chip-row"><h5>Local shapes · {localShapes.length}</h5><button type="button" className="btn ghost" onClick={()=>{try{setLocalShapes(validateLocalChordShapes(JSON.parse(localStorage.getItem(LOCAL_CHORDS_KEY)??"[]")));}catch{setBackupStatus("Could not refresh local shapes.");}}}>Refresh local shapes</button></div>
        {localShapes.map(shape=><div className="library-transition-row" key={shape.id}><strong>{shape.chord.name} · {shape.provenance}</strong><ChordDiagram chord={shape.chord}/><button type="button" className="btn ghost" onClick={()=>setLocalShapes(rows=>rows.filter(item=>item.id!==shape.id))}>Delete local shape</button></div>)}
        <details>
          <summary>Local human review handoff · {pendingShapeReviews.length} pending</summary>
          <p>Imported submissions remain local and pending. Automated pitch checks are not human verification, and no action here promotes a shape into the canonical library.</p>
          <label>Submitter / reviewer name<input maxLength={80} value={reviewerName} onChange={event=>setReviewerName(event.target.value)}/></label>
          <label>Attribution or decision note<textarea maxLength={500} value={reviewNote} onChange={event=>setReviewNote(event.target.value)}/></label>
          <div className="chip-row">
            <button type="button" className="btn" onClick={exportReviewPacket} disabled={!localShapes.length}>Export attributed review packet</button>
            <button type="button" className="btn" onClick={()=>reviewFileRef.current?.click()}>Import review packet</button>
            <input ref={reviewFileRef} hidden type="file" accept="application/json,.json" onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)void importReviewPacket(file);}}/>
          </div>
          {pendingShapeReviews.slice(0,40).map(item=><div className="library-transition-card" key={item.id}><strong>{item.shape.chord.name} · submitted by {item.attributedBy}</strong><small>Imported {new Date(item.importedAt).toLocaleString()} · {item.history.length} explicit human decision{item.history.length===1?"":"s"}</small><ChordDiagram chord={item.shape.chord}/><div className="chip-row"><button className="btn primary" type="button" onClick={()=>recordReview(item.id,"approved")}>Approve locally</button><button className="btn" type="button" onClick={()=>recordReview(item.id,"changes-requested")}>Request changes</button><button className="btn ghost" type="button" onClick={()=>recordReview(item.id,"rejected")}>Reject</button></div>{item.history.map((record,index)=><small key={`${record.timestamp}-${index}`}><strong>{record.reviewer}</strong> · {record.decision} · {new Date(record.timestamp).toLocaleString()}{record.note?` · ${record.note}`:""}</small>)}</div>)}
          {pendingShapeReviews.length>40?<small>Showing the first 40 of {pendingShapeReviews.length} validated local reviews.</small>:null}
        </details>
      </article>,
      <article><h4>Versioned local data backup</h4><p>Exports overrides, edit histories, collections, local shapes, and observed transition events. Invalid or oversized imports are rejected before application (maximum 256 KB).</p><div className="chip-row"><button className="btn" type="button" onClick={exportBackup}>Export local backup</button><button className="btn" type="button" onClick={()=>importFileRef.current?.click()}>Choose backup to import</button><input ref={importFileRef} hidden type="file" accept="application/json,.json" onChange={async event=>{const file=event.target.files?.[0];event.target.value="";if(!file)return;if(file.size>256000){setBackupStatus("Backup exceeds the 256 KB limit.");return;}try{const parsed=JSON.parse(await file.text());const validated=validateLibraryBackup(parsed);if(!validated.ok){setBackupStatus(validated.error);return;}setPendingBackup(parsed);setBackupStatus("Import validated. Choose whether to retain current conflicting local records or use imported records.");}catch{setBackupStatus("Invalid JSON backup; no local data was changed.");}}}/></div>{pendingBackup !== null&&<div className="chip-row"><button className="btn primary" type="button" onClick={()=>acceptBackup(false)}>Keep local conflicts and merge</button><button className="btn" type="button" onClick={()=>acceptBackup(true)}>Use imported records</button><button className="btn ghost" type="button" onClick={()=>{setPendingBackup(null);setBackupStatus("Import cancelled.");}}>Cancel import</button></div>}<p role="status" aria-live="polite">{backupStatus}</p></article>
    ]); return panelOrder.map(id=>({id,node:panels[PANEL_IDS.indexOf(id)]})).filter(x=>x.node&&!hiddenPanels.includes(x.id)&&(!blindActive||x.id==="blind")).map(x=>x.node); })()}</div>
    <div className="chord-lab-today"><strong>Today&apos;s pinned set ({todayEntries.length}/{MAX_PINNED})</strong>{todayEntries.length ? todayEntries.map(e => <button key={e.id} className="inline-link" type="button" onClick={() => onSelect(e)}>{e.chord.name} · {e.position}</button>) : <span>Pin up to {MAX_PINNED} chord shapes.</span>}</div>
  </section>;
}
