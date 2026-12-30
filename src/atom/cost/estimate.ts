export type ScenarioMoney = {
  ttsHdUsd: number;
  ttsTurboUsd: number;
  asrUsd: number;
  gpt4oRub: number;
};

export type MinuteEstimate = {
  minutes: number;
  turns: number;
  ttsChars: number;
  sttAudioSeconds: number;
  inputTokens: number;
  outputTokens: number;
  measuredAtomBill: "unknown";
  scenario: ScenarioMoney;
  assumptions: string[];
};

const TURNS_PER_MINUTE = 3;
const TTS_CHARS_PER_TURN = 140;
const STT_SECONDS_PER_TURN = 8;
const INPUT_TOKENS_PER_TURN = 800;
const OUTPUT_TOKENS_PER_TURN = 120;

export const PUBLISHED = {
  ttsHdUsdPerMillion: 100,
  ttsTurboUsdPerMillion: 60,
  asrUsdPerHour: 0.38,
  gpt4oInputRubPerMillion: 308.46,
  gpt4oOutputRubPerMillion: 1233.82,
};

export function estimateVoiceMinutes(minutes: number): MinuteEstimate {
  const turns = TURNS_PER_MINUTE * minutes;
  const ttsChars = turns * TTS_CHARS_PER_TURN;
  const sttAudioSeconds = turns * STT_SECONDS_PER_TURN;
  const inputTokens = turns * INPUT_TOKENS_PER_TURN;
  const outputTokens = turns * OUTPUT_TOKENS_PER_TURN;
  return {
    minutes,
    turns,
    ttsChars,
    sttAudioSeconds,
    inputTokens,
    outputTokens,
    measuredAtomBill: "unknown",
    scenario: {
      ttsHdUsd: roundUsd((ttsChars * PUBLISHED.ttsHdUsdPerMillion) / 1_000_000),
      ttsTurboUsd: roundUsd((ttsChars * PUBLISHED.ttsTurboUsdPerMillion) / 1_000_000),
      asrUsd: roundUsd((sttAudioSeconds / 3600) * PUBLISHED.asrUsdPerHour),
      gpt4oRub: roundRub(
        (inputTokens * PUBLISHED.gpt4oInputRubPerMillion) / 1_000_000 +
          (outputTokens * PUBLISHED.gpt4oOutputRubPerMillion) / 1_000_000,
      ),
    },
    assumptions: [
      "Scenario estimate only, not a measured ATOM bill and not an invoice.",
      "Assumes 3 voice turns per minute of continuous dialogue.",
      "Assumes 140 spoken TTS characters per assistant reply.",
      "Assumes 8 seconds of user speech per turn for ASR duration.",
      "Assumes each TTS character is 1 billable MiniMax character. Cyrillic is not named in the published counting rule.",
      "Assumes one STT, one ask, and one TTS synthesis per turn. Phrase prefetch pipelines the same reply and is not counted twice.",
      "Assumes 800 Polza input tokens and 120 output tokens per ask for the GPT-4o catalog scenario only.",
      "Published MiniMax prices: speech-2.8-hd $100/M characters, speech-2.8-turbo $60/M characters, ASR asr-1.0 $0.38/hour.",
      "Published Polza GPT-4o catalog price: 308.46 RUB / 1M input tokens, 1233.82 RUB / 1M output tokens. This is not ATOM's identified model.",
      "Measured ATOM bill stays unknown because live STT provider, ask model id, and MiniMax TTS model id are unknown.",
    ],
  };
}

function roundUsd(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function roundRub(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}
