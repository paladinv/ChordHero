import type { LanguageCode } from "./localeClient";

type CommandPhrases = { start: string[]; pause: string[]; faster: string[]; slower: string[]; repeat: string[]; mark: string[] };
export type RightHandVoiceCommand = keyof CommandPhrases;

export const RIGHT_HAND_VOICE_LOCALE_TAG: Record<LanguageCode, string> = {
  en: "en-US", es: "es-ES", fr: "fr-FR", de: "de-DE", it: "it-IT", pt: "pt-BR", nl: "nl-NL", pl: "pl-PL", ru: "ru-RU", uk: "uk-UA", tr: "tr-TR", ar: "ar-SA", he: "he-IL", hi: "hi-IN", bn: "bn-BD", ur: "ur-PK", id: "id-ID", vi: "vi-VN", th: "th-TH", ja: "ja-JP", ko: "ko-KR", "zh-CN": "zh-CN", "zh-TW": "zh-TW"
};
const COMMANDS: Record<LanguageCode, CommandPhrases> = {
  en: { start: ["start", "play"], pause: ["pause", "stop"], faster: ["faster"], slower: ["slower"], repeat: ["repeat loop", "repeat", "again", "retry"], mark: ["mark miss", "mark mistake", "mark step"] },
  es: { start: ["empezar", "iniciar", "reproducir"], pause: ["pausar", "detener", "parar"], faster: ["más rápido", "mas rapido"], slower: ["más lento", "mas lento"], repeat: ["repetir bucle", "repetir", "otra vez"], mark: ["marcar error", "marcar paso"] },
  fr: { start: ["démarrer", "demarrer", "lancer", "jouer"], pause: ["pause", "arrêter", "arreter"], faster: ["plus vite"], slower: ["plus lentement"], repeat: ["répéter boucle", "répéter", "repeter", "encore"], mark: ["marquer erreur", "marquer étape", "marquer etape"] },
  de: { start: ["starten", "abspielen", "los"], pause: ["pause", "stoppen"], faster: ["schneller"], slower: ["langsamer"], repeat: ["schleife wiederholen", "wiederholen", "nochmal"], mark: ["fehler markieren", "schritt markieren"] },
  it: { start: ["inizia", "avvia", "riproduci"], pause: ["pausa", "ferma"], faster: ["più veloce", "piu veloce"], slower: ["più lento", "piu lento"], repeat: ["ripeti ciclo", "ripeti", "ancora"], mark: ["segna errore", "segna passaggio"] },
  pt: { start: ["iniciar", "começar", "comecar", "tocar"], pause: ["pausar", "parar"], faster: ["mais rápido", "mais rapido"], slower: ["mais devagar"], repeat: ["repetir ciclo", "repetir", "de novo"], mark: ["marcar erro", "marcar etapa"] },
  nl: { start: ["start", "beginnen", "afspelen"], pause: ["pauze", "stoppen"], faster: ["sneller"], slower: ["langzamer"], repeat: ["lus herhalen", "herhalen", "opnieuw"], mark: ["fout markeren", "stap markeren"] },
  pl: { start: ["start", "zacznij", "graj"], pause: ["pauza", "stop"], faster: ["szybciej"], slower: ["wolniej"], repeat: ["powtórz pętlę", "powtórz", "jeszcze raz"], mark: ["zaznacz błąd", "zaznacz krok"] },
  ru: { start: ["старт", "начать", "играть"], pause: ["пауза", "стоп"], faster: ["быстрее"], slower: ["медленнее"], repeat: ["повторить цикл", "повторить", "еще раз", "ещё раз"], mark: ["отметить ошибку", "отметить шаг"] },
  uk: { start: ["старт", "почати", "грати"], pause: ["пауза", "зупинити"], faster: ["швидше"], slower: ["повільніше"], repeat: ["повторити цикл", "повторити", "ще раз"], mark: ["позначити помилку", "позначити крок"] },
  tr: { start: ["başla", "basla", "çal", "cal"], pause: ["duraklat", "durdur"], faster: ["hızlandır", "hizlandir"], slower: ["yavaşlat", "yavaslat"], repeat: ["döngüyü tekrarla", "tekrar", "yeniden"], mark: ["hatayı işaretle", "adımı işaretle"] },
  ar: { start: ["ابدأ", "شغل", "تشغيل"], pause: ["إيقاف مؤقت", "توقف", "إيقاف"], faster: ["أسرع"], slower: ["أبطأ"], repeat: ["كرر الحلقة", "كرر", "مرة أخرى"], mark: ["ضع علامة على الخطأ", "ضع علامة على الخطوة"] },
  he: { start: ["התחל", "נגן"], pause: ["השהה", "עצור"], faster: ["מהר יותר"], slower: ["לאט יותר"], repeat: ["חזור על הלולאה", "חזור", "שוב"], mark: ["סמן שגיאה", "סמן שלב"] },
  hi: { start: ["शुरू", "चलाएँ", "चलाओ"], pause: ["रोकें", "रुको"], faster: ["तेज़", "तेजी से"], slower: ["धीमा", "धीरे"], repeat: ["दोहराएँ", "फिर से"], mark: ["गलती चिह्नित करें", "चरण चिह्नित करें"] },
  bn: { start: ["শুরু", "চালান"], pause: ["বিরতি", "থামুন"], faster: ["দ্রুত"], slower: ["ধীরে"], repeat: ["আবার", "পুনরাবৃত্তি"], mark: ["ভুল চিহ্নিত", "ধাপ চিহ্নিত"] },
  ur: { start: ["شروع", "چلائیں"], pause: ["روکیں", "رکیں"], faster: ["تیز"], slower: ["آہستہ"], repeat: ["دوبارہ", "پھر سے"], mark: ["غلطی نشان", "مرحلہ نشان"] },
  id: { start: ["mulai", "mainkan"], pause: ["jeda", "berhenti"], faster: ["lebih cepat"], slower: ["lebih lambat"], repeat: ["ulangi putaran", "ulangi", "lagi"], mark: ["tandai kesalahan", "tandai langkah"] },
  vi: { start: ["bắt đầu", "bat dau", "phát", "phat"], pause: ["tạm dừng", "tam dung", "dừng", "dung"], faster: ["nhanh hơn", "nhanh hon"], slower: ["chậm hơn", "cham hon"], repeat: ["lặp lại vòng", "lap lai vong", "lặp lại", "lap lai"], mark: ["đánh dấu lỗi", "danh dau loi", "đánh dấu bước"] },
  th: { start: ["เริ่ม", "เล่น"], pause: ["หยุดชั่วคราว", "หยุด"], faster: ["เร็วขึ้น"], slower: ["ช้าลง"], repeat: ["ทำซ้ำ", "อีกครั้ง"], mark: ["ทำเครื่องหมายข้อผิดพลาด", "ทำเครื่องหมายขั้นตอน"] },
  ja: { start: ["開始", "再生"], pause: ["一時停止", "停止"], faster: ["速く", "早く"], slower: ["ゆっくり", "遅く"], repeat: ["ループを繰り返す", "繰り返す", "もう一度"], mark: ["ミスを記録", "ステップを記録"] },
  ko: { start: ["시작", "재생"], pause: ["일시정지", "중지"], faster: ["빠르게"], slower: ["느리게"], repeat: ["구간 반복", "반복", "다시"], mark: ["실수 표시", "단계 표시"] },
  "zh-CN": { start: ["开始", "播放"], pause: ["暂停", "停止"], faster: ["快一点"], slower: ["慢一点"], repeat: ["重复循环", "重复", "再来一次"], mark: ["标记错误", "标记步骤"] },
  "zh-TW": { start: ["開始", "播放"], pause: ["暫停", "停止"], faster: ["快一點"], slower: ["慢一點"], repeat: ["重複循環", "重複", "再一次"], mark: ["標記錯誤", "標記步驟"] }
};

function normalizeSpeech(text: string) {
  return text.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.,!?;:]/g, " ").replace(/\s+/g, " ").trim();
}

export function matchRightHandVoiceCommand(text: string, language: LanguageCode): RightHandVoiceCommand | null {
  const normalized = normalizeSpeech(text);
  const phrases = COMMANDS[language];
  const ordered: RightHandVoiceCommand[] = ["mark", "repeat", "faster", "slower", "pause", "start"];
  return ordered.find((command) => phrases[command].some((phrase) => normalized.includes(normalizeSpeech(phrase)))) ?? null;
}

export function rightHandVoiceCommandExamples(language: LanguageCode) {
  const phrases = COMMANDS[language];
  return [phrases.start[0], phrases.pause[0], phrases.faster[0], phrases.slower[0], phrases.repeat[0], phrases.mark[0]];
}
