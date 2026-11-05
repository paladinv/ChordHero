"use client";

import RightHandChordCalibration, { type ChordCalibrationProfile } from "./RightHandChordCalibration";

type Props = {
  exerciseId: string;
  chords: string[];
  instrument: "acoustic" | "electric";
  setupId: string;
  setupName: string;
  tuning: string;
  onChange: (profile: ChordCalibrationProfile | null) => void;
  onBeforeRecord?: () => void | Promise<void>;
  onBusyChange: (busy: boolean) => void;
};

export default function RightHandChordSetup({ exerciseId, chords, instrument, setupId, setupName, tuning, onChange, onBeforeRecord, onBusyChange }: Props) {
  return <RightHandChordCalibration key={JSON.stringify([exerciseId, setupId, tuning])} chords={chords} instrument={instrument} setupId={setupId} setupName={setupName} initialTuning={tuning} showTuning={false} onChange={onChange} onBeforeRecord={onBeforeRecord} onBusyChange={onBusyChange} />;
}
