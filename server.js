import dotenv from "dotenv";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 3000);

const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
const apiKey = process.env.AZURE_OPENAI_API_KEY;
const deployment = process.env.AZURE_OPENAI_DEPLOYMENT;
const apiVersion = process.env.AZURE_OPENAI_API_VERSION || "2024-02-15-preview";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

function validateConfig() {
  const missing = [];
  if (!endpoint) missing.push("AZURE_OPENAI_ENDPOINT");
  if (!apiKey) missing.push("AZURE_OPENAI_API_KEY");
  if (!deployment) missing.push("AZURE_OPENAI_DEPLOYMENT");
  return missing;
}

function buildPrompt(payload) {
  return [
    {
      role: "system",
      content:
        "너는 중학교 2학년 학생을 돕는 학습 코치다. 반드시 JSON으로만 답하고, 키는 strengths, gaps, improvements, rewrittenExample 네 가지를 포함한다. 비난하지 말고 구체적으로 설명한다."
    },
    {
      role: "user",
      content: [
        `과목: ${payload.subject}`,
        `문제: ${payload.question}`,
        `학생 답안: ${payload.studentAnswer}`,
        `모범답안/평가기준: ${payload.referenceAnswer}`,
        "응답 형식(JSON): {\"strengths\":\"...\",\"gaps\":\"...\",\"improvements\":\"...\",\"rewrittenExample\":\"...\"}"
      ].join("\n")
    }
  ];
}

app.post("/api/ai-feedback", async (req, res) => {
  const missing = validateConfig();
  if (missing.length > 0) {
    return res.status(500).json({
      error: `Azure OpenAI 환경변수가 누락되었습니다: ${missing.join(", ")}`
    });
  }

  const { subject, question, studentAnswer, referenceAnswer } = req.body || {};
  if (!subject || !question || !studentAnswer || !referenceAnswer) {
    return res.status(400).json({ error: "필수 입력이 누락되었습니다." });
  }

  try {
    const url = `${endpoint.replace(/\/$/, "")}/openai/deployments/${deployment}/chat/completions?api-version=${apiVersion}`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey
      },
      body: JSON.stringify({
        messages: buildPrompt({ subject, question, studentAnswer, referenceAnswer }),
        temperature: 0.3,
        response_format: { type: "json_object" }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      return res.status(502).json({ error: `Azure OpenAI 호출 실패: ${errorText}` });
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      return res.status(502).json({ error: "모델 응답이 비어 있습니다." });
    }

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      return res.status(502).json({ error: "모델 응답을 JSON으로 해석할 수 없습니다." });
    }

    const result = {
      strengths: (parsed.strengths || "").toString(),
      gaps: (parsed.gaps || "").toString(),
      improvements: (parsed.improvements || "").toString(),
      rewrittenExample: (parsed.rewrittenExample || "").toString()
    };

    if (!result.strengths || !result.gaps || !result.improvements || !result.rewrittenExample) {
      return res.status(502).json({ error: "필수 피드백 필드가 누락되었습니다." });
    }

    return res.json(result);
  } catch (error) {
    return res.status(500).json({ error: `서버 오류: ${error.message}` });
  }
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(port, () => {
  console.log(`School Check AI server running at http://localhost:${port}`);
});
