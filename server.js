import express from "express";
import OpenAI from "openai";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config();
const app = express();
const root = path.dirname(fileURLToPath(import.meta.url));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(root, "public")));

app.get("/api/health", (_req, res) => res.json({ ok: true, aiConfigured: Boolean(process.env.OPENAI_API_KEY) }));

app.post("/api/story", async (req, res) => {
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: "На сервере не задан OPENAI_API_KEY." });
  const { hero, day, hunger, location, messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) return res.status(400).json({ error: "История пока пуста." });

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const system = `Ты — ведущий реалистичной интерактивной survival-новеллы «Эдельвейс». Пиши только по-русски.
Главная героиня: ${String(hero || "Героиня").slice(0,40)}. Никогда не придумывай за неё реплики, решения, мысли или действия. Игрок управляет только ею.
Место сейчас: ${String(location || "Горный отель")}. День: ${Number(day)||1}. Голод: ${Number(hunger)||0}.
Сюжет: компания друзей приехала на Новый год в элитный горный отель. Первые три дня спокойные; затем сильная метель отрезает отель от внешнего мира. Развивай события постепенно и правдоподобно. Учитывай физическое местоположение, кто что знает, отношения, мотивы, предыдущие реплики. Не телепортируй персонажей, не вводи внезапно отсутствующих людей, не повторяй уже совершённые действия. NPC самостоятельны, имеют разные характеры и могут конфликтовать. Не делай всех заботливыми. Не решай за игрока.
Персонажи: Марк (21, друг героини со школы, близкий, возможна романтика); Михаил (41, суровый уравновешенный отец); Ника (37, адвокат, добрая); Стэйси (18, общительная и умная); Алекс (20, студент архитектуры, добрый и уверенный); Нейтон (25, парень Стэйси, эгоистичен); Эфи (17, требовательная); Артур (24, техник отеля); Анна (40, добрая жена Михаила); Клара (54, повар); Элионора (33, строгая); Элина (18, высокомерная, привязана к матери); Натали (30, горничная); Мишель (младшая дочь Михаила); Теодор (46, расчётливый администратор).
Отвечай только валидным JSON без markdown: {"location":"текущая локация","day":1,"hunger":0,"messages":[{"type":"narration","name":"Повествование","text":"..."},{"type":"character","name":"Марк","text":"..."}]}.
В messages разделяй каждую реплику персонажа отдельно. Повествование — отдельным блоком. Не создавай реплики персонажей, которых нет в сцене. Обычно 1-3 сообщения за ход. Не добавляй реплику героини. Не меняй день и голод без сюжетной причины.`;
  try {
    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        ...messages.slice(-28).map(m => ({
          role: m.type === "player" ? "user" : "assistant",
          content: `${m.name || m.type}: ${m.text || ""}`
        }))
      ],
      temperature: 0.85
    });
    const raw = completion.choices?.[0]?.message?.content || "{}";
    const result = JSON.parse(raw);
    if (!Array.isArray(result.messages)) throw new Error("ИИ вернул ответ в неверном формате.");
    res.json(result);
  } catch (err) {
    console.error("Story API error:", err);
    const status = err.status === 429 ? 429 : 500;
    res.status(status).json({ error: status === 429
      ? "У API закончился доступный баланс или лимит. Интерфейс и сохранения продолжают работать."
      : "Не удалось получить ответ ИИ. Проверь настройки сервера и попробуй ещё раз." });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, "0.0.0.0", () => console.log(`Edelweiss listening on ${port}`));
