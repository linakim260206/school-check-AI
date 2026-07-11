function tokenize(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9가-힣\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

function keywordOverlap(studentAnswer, referenceAnswer) {
  const student = new Set(tokenize(studentAnswer));
  const reference = Array.from(new Set(tokenize(referenceAnswer)));
  if (reference.length === 0) {
    return { hitRate: 0, hits: [], misses: [] };
  }

  const hits = reference.filter((word) => student.has(word));
  const misses = reference.filter((word) => !student.has(word));

  return {
    hitRate: hits.length / reference.length,
    hits,
    misses
  };
}

function normalizeFeedback(payload) {
  return {
    strengths: (payload.strengths || "").toString().trim(),
    gaps: (payload.gaps || "").toString().trim(),
    improvements: (payload.improvements || "").toString().trim(),
    rewrittenExample: (payload.rewrittenExample || "").toString().trim()
  };
}

export async function generateAzureOpenAIFeedback(practice) {
  const response = await fetch("/api/ai-feedback", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(practice)
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (payload.error || "AI 피드백 생성에 실패했습니다.").toString();
    throw new Error(message);
  }

  const normalized = normalizeFeedback(payload);
  if (!normalized.strengths || !normalized.gaps || !normalized.improvements || !normalized.rewrittenExample) {
    throw new Error("AI 응답 형식이 올바르지 않습니다.");
  }

  return normalized;
}

export function generateMockFeedback(practice) {
  const overlap = keywordOverlap(practice.studentAnswer, practice.referenceAnswer);
  const hitText = overlap.hits.slice(0, 4).join(", ");
  const missText = overlap.misses.slice(0, 4).join(", ");

  let level = "기초";
  if (overlap.hitRate >= 0.65) {
    level = "우수";
  } else if (overlap.hitRate >= 0.35) {
    level = "보통";
  }

  const strengths =
    overlap.hits.length > 0
      ? `핵심 개념 중 ${hitText}를 답안에 포함했어요. 방향은 잘 잡혀 있어요.`
      : "문제의 주제를 파악하려는 시도가 보여요. 먼저 핵심 용어를 2~3개 정리하면 더 좋아요.";

  const gaps =
    overlap.misses.length > 0
      ? `${missText} 관련 설명이 부족해요. 특히 원인, 과정, 결과를 연결해 설명해 보세요.`
      : "핵심 키워드가 전반적으로 포함되었지만 문장 간 연결이 조금 약해요.";

  const improvements =
    "답안을 3문장 구조로 다시 써보세요. 1) 개념 정의 2) 작동 원리 3) 문제에서 요구한 결론. 각 문장에 근거 키워드를 1개 이상 넣어보면 정확도가 올라가요.";

  const rewrittenExample =
    `${practice.referenceAnswer}\n\n위처럼 그대로 외우기보다, 네 문장으로 바꿔서 자신만의 표현으로 다시 적어보면 시험에서 더 잘 기억할 수 있어요.`;

  return {
    level,
    strengths,
    gaps,
    improvements,
    rewrittenExample
  };
}
