import type { LanguageCode } from "./localization";

type CommandLabels = { next: string; repeat: string; clean: string; pause: string };
export type TrainerGuidanceCopy = {
  voiceTitle: string;
  voiceListeningFor: (labels: CommandLabels) => string;
  voiceOff: string;
  voiceNotice: string;
  voiceUnclear: string;
  voiceNoAction: (command: string) => string;
  voiceUnsupported: string;
  voicePermissionDenied: string;
  voiceStopped: string;
  voiceStartError: string;
  voiceHeard: (command: string) => string;
  angleFretting: string;
  angleStrumming: string;
  angleNeck: string;
  focusFretting: string;
  focusStrumming: string;
  focusNeck: string;
  stepStart: string;
  stepPivot: string;
  stepLand: string;
  chooseChords: string;
  playStoryboard: string;
  nextCue: string;
  storyboardNotice: string;
};

const COPY: Partial<Record<LanguageCode, TrainerGuidanceCopy>> = {
  en: {
    voiceTitle: "Optional spoken controls",
    voiceListeningFor: ({ next, repeat, clean, pause }) => `Say “${next}”, “${repeat}”, “${clean}”, or “${pause}”.`,
    voiceOff: "Voice controls are off.",
    voiceNotice: "Listening starts only after you enable it. Speech may be processed by your browser or its recognition provider; this app does not save audio or transcripts.",
    voiceUnclear: "Command unclear; try again.",
    voiceNoAction: (command) => `No action for “${command}”.`,
    voiceUnsupported: "Speech recognition is not supported in this browser.",
    voicePermissionDenied: "Microphone permission was denied.",
    voiceStopped: "Voice listening stopped because the round is not running.",
    voiceStartError: "Voice recognition could not start. Check browser permissions and try again.",
    voiceHeard: (command) => `Heard: ${command}.`,
    angleFretting: "Fretting-hand view", angleStrumming: "Strumming-hand view", angleNeck: "Neck-side view",
    focusFretting: "Watch the shared finger and keep the thumb soft.", focusStrumming: "Keep the strumming hand moving through the change.", focusNeck: "Check fingertip approach and avoid a sharply bent wrist.",
    stepStart: "Set up with a relaxed hand near the starting shape.",
    stepPivot: "Keep a shared finger planted; move only the other fingers.",
    stepLand: "Settle into the target chord, then check for relaxed pressure.",
    chooseChords: "Choose a current chord and a target shape to preview the transition.",
    playStoryboard: "Play 3-step animation", nextCue: "Next cue",
    storyboardNotice: "Diagram-based guide only; it does not assess technique or load remote video. Motion stops when the guide closes.",
  },
  es: {
    voiceTitle: "Controles de voz opcionales",
    voiceListeningFor: ({ next, repeat, clean, pause }) => `Di «${next}», «${repeat}», «${clean}» o «${pause}».`,
    voiceOff: "Los controles de voz están desactivados.",
    voiceNotice: "La escucha solo comienza cuando la activas. El navegador o su proveedor de reconocimiento puede procesar la voz; esta app no guarda audio ni transcripciones.",
    voiceUnclear: "No se entendió el comando; inténtalo de nuevo.",
    voiceNoAction: (command) => `No hay ninguna acción para «${command}».`,
    voiceUnsupported: "Este navegador no admite reconocimiento de voz.",
    voicePermissionDenied: "Se denegó el permiso del micrófono.",
    voiceStopped: "La escucha se detuvo porque la ronda no está en marcha.",
    voiceStartError: "No se pudo iniciar el reconocimiento de voz. Revisa los permisos del navegador.",
    voiceHeard: (command) => `Detectado: ${command}.`,
    angleFretting: "Vista de la mano del mástil", angleStrumming: "Vista de la mano de rasgueo", angleNeck: "Vista desde el lateral del mástil",
    focusFretting: "Observa el dedo común y mantén el pulgar relajado.", focusStrumming: "Mantén el movimiento de rasgueo mientras cambias.", focusNeck: "Comprueba la posición de los dedos y evita doblar mucho la muñeca.",
    stepStart: "Relaja la mano y acércala a la forma inicial.",
    stepPivot: "Mantén un dedo común apoyado y mueve solo los demás.",
    stepLand: "Forma el acorde objetivo y comprueba que la presión sea relajada.",
    chooseChords: "Elige el acorde actual y la forma objetivo para previsualizar el cambio.",
    playStoryboard: "Reproducir animación de 3 pasos", nextCue: "Siguiente indicación",
    storyboardNotice: "Guía basada en diagramas; no evalúa la técnica ni carga vídeos remotos. La animación se detiene al cerrar la guía.",
  },
  fr: {
    voiceTitle: "Commandes vocales facultatives",
    voiceListeningFor: ({ next, repeat, clean, pause }) => `Dites « ${next} », « ${repeat} », « ${clean} » ou « ${pause} ».`,
    voiceOff: "Les commandes vocales sont désactivées.",
    voiceNotice: "L’écoute démarre uniquement après activation. Le navigateur ou son fournisseur de reconnaissance peut traiter la voix ; l’app n’enregistre ni audio ni transcription.",
    voiceUnclear: "Commande peu claire ; réessayez.",
    voiceNoAction: (command) => `Aucune action pour « ${command} ».`,
    voiceUnsupported: "La reconnaissance vocale n’est pas prise en charge par ce navigateur.",
    voicePermissionDenied: "L’autorisation du microphone a été refusée.",
    voiceStopped: "L’écoute vocale s’est arrêtée car la manche n’est pas en cours.",
    voiceStartError: "Impossible de démarrer la reconnaissance vocale. Vérifiez les autorisations du navigateur.",
    voiceHeard: (command) => `Entendu : ${command}.`,
    angleFretting: "Vue de la main sur le manche", angleStrumming: "Vue de la main de grattage", angleNeck: "Vue côté manche",
    focusFretting: "Observez le doigt commun et gardez le pouce souple.", focusStrumming: "Gardez la main de grattage en mouvement pendant le changement.", focusNeck: "Vérifiez l’approche des doigts et évitez de trop plier le poignet.",
    stepStart: "Détendez la main près de la position de départ.",
    stepPivot: "Gardez un doigt commun en place et ne bougez que les autres.",
    stepLand: "Placez l’accord cible, puis vérifiez que la pression reste légère.",
    chooseChords: "Choisissez l’accord actuel et la forme cible pour prévisualiser la transition.",
    playStoryboard: "Lire l’animation en 3 étapes", nextCue: "Indice suivant",
    storyboardNotice: "Guide illustré uniquement ; il n’évalue pas la technique et ne charge aucune vidéo distante. L’animation s’arrête à la fermeture.",
  },
  de: {
    voiceTitle: "Optionale Sprachsteuerung",
    voiceListeningFor: ({ next, repeat, clean, pause }) => `Sage „${next}“, „${repeat}“, „${clean}“ oder „${pause}“.`,
    voiceOff: "Sprachsteuerung ist ausgeschaltet.",
    voiceNotice: "Die Erkennung startet erst nach deiner Aktivierung. Browser oder Spracherkennungsanbieter können Sprache verarbeiten; diese App speichert weder Audio noch Transkripte.",
    voiceUnclear: "Befehl unklar; bitte erneut versuchen.",
    voiceNoAction: (command) => `Keine Aktion für „${command}“.`,
    voiceUnsupported: "Dieser Browser unterstützt keine Spracherkennung.",
    voicePermissionDenied: "Der Mikrofonzugriff wurde verweigert.",
    voiceStopped: "Spracherkennung beendet, weil gerade keine Runde läuft.",
    voiceStartError: "Spracherkennung konnte nicht starten. Prüfe die Browserberechtigungen.",
    voiceHeard: (command) => `Erkannt: ${command}.`,
    angleFretting: "Greifhand-Ansicht", angleStrumming: "Schlaghand-Ansicht", angleNeck: "Ansicht von der Halsseite",
    focusFretting: "Achte auf den gemeinsamen Finger und halte den Daumen locker.", focusStrumming: "Lass die Schlaghand während des Wechsels in Bewegung.", focusNeck: "Prüfe die Fingerhaltung und vermeide ein stark abgeknicktes Handgelenk.",
    stepStart: "Hand entspannen und nahe an die Ausgangsform bringen.",
    stepPivot: "Einen gemeinsamen Finger liegen lassen und nur die anderen bewegen.",
    stepLand: "Zielakkord greifen und auf lockeren Druck achten.",
    chooseChords: "Wähle Ausgangs- und Zielakkord, um den Wechsel anzusehen.",
    playStoryboard: "3-Schritt-Animation abspielen", nextCue: "Nächster Hinweis",
    storyboardNotice: "Nur eine Diagrammhilfe; sie bewertet keine Technik und lädt keine Videos. Die Bewegung stoppt beim Schließen.",
  },
  it: {
    voiceTitle: "Controlli vocali facoltativi",
    voiceListeningFor: ({ next, repeat, clean, pause }) => `Di’ “${next}”, “${repeat}”, “${clean}” oppure “${pause}”.`,
    voiceOff: "I controlli vocali sono disattivati.",
    voiceNotice: "L’ascolto inizia solo dopo l’attivazione. Il browser o il servizio di riconoscimento può elaborare la voce; l’app non salva audio né trascrizioni.",
    voiceUnclear: "Comando poco chiaro; riprova.",
    voiceNoAction: (command) => `Nessuna azione per “${command}”.`,
    voiceUnsupported: "Il riconoscimento vocale non è supportato da questo browser.",
    voicePermissionDenied: "Il permesso del microfono è stato negato.",
    voiceStopped: "L’ascolto vocale è terminato perché il turno non è attivo.",
    voiceStartError: "Impossibile avviare il riconoscimento vocale. Controlla i permessi del browser.",
    voiceHeard: (command) => `Rilevato: ${command}.`,
    angleFretting: "Vista della mano sulla tastiera", angleStrumming: "Vista della mano che strumma", angleNeck: "Vista laterale del manico",
    focusFretting: "Osserva il dito in comune e mantieni morbido il pollice.", focusStrumming: "Mantieni la mano in movimento durante il cambio.", focusNeck: "Controlla l’appoggio delle dita ed evita di piegare troppo il polso.",
    stepStart: "Rilassa la mano vicino alla forma iniziale.",
    stepPivot: "Tieni fermo un dito in comune e muovi solo gli altri.",
    stepLand: "Forma l’accordo obiettivo e controlla che la pressione sia rilassata.",
    chooseChords: "Scegli l’accordo corrente e la forma obiettivo per vedere il cambio.",
    playStoryboard: "Riproduci animazione in 3 passaggi", nextCue: "Indicazione successiva",
    storyboardNotice: "Guida solo illustrata: non valuta la tecnica e non carica video remoti. L’animazione si ferma quando chiudi la guida.",
  },
  pt: {
    voiceTitle: "Controles de voz opcionais",
    voiceListeningFor: ({ next, repeat, clean, pause }) => `Diga “${next}”, “${repeat}”, “${clean}” ou “${pause}”.`,
    voiceOff: "Os controles de voz estão desativados.",
    voiceNotice: "A escuta só começa depois que você a ativa. O navegador ou o provedor de reconhecimento pode processar a voz; o app não salva áudio nem transcrições.",
    voiceUnclear: "Comando não entendido; tente novamente.",
    voiceNoAction: (command) => `Nenhuma ação para “${command}”.`,
    voiceUnsupported: "Este navegador não oferece reconhecimento de voz.",
    voicePermissionDenied: "A permissão do microfone foi negada.",
    voiceStopped: "A escuta foi interrompida porque a rodada não está em andamento.",
    voiceStartError: "Não foi possível iniciar o reconhecimento de voz. Confira as permissões do navegador.",
    voiceHeard: (command) => `Ouvido: ${command}.`,
    angleFretting: "Visão da mão no braço", angleStrumming: "Visão da mão de batida", angleNeck: "Visão lateral do braço",
    focusFretting: "Observe o dedo compartilhado e mantenha o polegar relaxado.", focusStrumming: "Mantenha a mão de batida em movimento durante a troca.", focusNeck: "Confira a posição dos dedos e evite dobrar demais o pulso.",
    stepStart: "Relaxe a mão perto da forma inicial.",
    stepPivot: "Mantenha um dedo compartilhado no lugar e mova apenas os outros.",
    stepLand: "Monte o acorde de destino e verifique se a pressão está relaxada.",
    chooseChords: "Escolha o acorde atual e a forma de destino para pré-visualizar a troca.",
    playStoryboard: "Reproduzir animação de 3 etapas", nextCue: "Próxima dica",
    storyboardNotice: "Guia somente por diagramas; não avalia a técnica nem carrega vídeos remotos. O movimento para ao fechar o guia.",
  },
};

export function trainerGuidanceCopy(language: LanguageCode): TrainerGuidanceCopy {
  return COPY[language] ?? COPY.en!;
}
