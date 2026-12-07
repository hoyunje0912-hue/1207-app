import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { inArray } from 'drizzle-orm'
import { connectDatabase } from '../server/database.js'
import {
  dialect, lesson, lessonVocab, practiceItem, practiceReference, scenario, vocab, vocabDialect,
} from './schema.js'

const license = '客家委員會・哈客網路學院（CC BY 4.0）'
const dictionary = 'https://elearning.hakka.gov.tw/hakka/dictionary'
type SeedForm = {
  dialectId: string; term: string; pinyin: string; exampleHakka: string | null;
  exampleMandarin: string | null; exampleAudioUrl: string | null; audioUrl: string;
  sourceUrl: string; duration: number | null;
}
type SeedWord = { id: string; scenarioId: string; meaning: string; forms: SeedForm[] }
const words: SeedWord[] = JSON.parse(readFileSync(new URL('./content.json', import.meta.url), 'utf8'))

const scenarios = [
  { id: 'life', name: '生活' }, { id: 'commute', name: '通勤' }, { id: 'work', name: '職場' },
  { id: 'family', name: '家庭' }, { id: 'shopping', name: '購物' },
]
const lessons = [
  { id: 'lunch-break', scenarioId: 'life', title: '午休練習：吃飯和喝茶',
    description: '聽兩句用餐時會遇到的客語，練習說「吃飯」、「喝茶」和「謝謝」。', wordIds: ['eat', 'tea', 'thanks'] },
  { id: 'on-the-train', scenarioId: 'commute', title: '搭火車去旅行',
    description: '在月台或通勤車上聽例句，分辨「火車」和「高鐵」的客語發音。', wordIds: ['train', 'high-speed-rail'] },
  { id: 'office-chat', scenarioId: 'work', title: '上班、開會、下班',
    description: '從三個辦公室最常用的詞開始，練習描述一天的工作安排。', wordIds: ['meeting', 'work', 'after-work'] },
  { id: 'tech-at-work', scenarioId: 'work', title: '手機上網和用電腦',
    description: '把手機、上網和電腦這些科技詞彙，用客語說一次。', wordIds: ['internet', 'phone', 'computer'] },
  { id: 'family-chat', scenarioId: 'family', title: '和家人多聊一句',
    description: '聽聽怎麼稱呼阿公，再練習說「辛苦」。', wordIds: ['effort', 'grandpa'] },
  { id: 'at-the-market', scenarioId: 'shopping', title: '市場裡買好料',
    description: '跟著市場情境聽兩句例句，記住「市場」和「便宜」怎麼說。', wordIds: ['market', 'cheap'] },
]

const sourceWords = new Map(words.map((word) => [word.id, word]))
const verified = 'verified' as const
if (!process.env.DATABASE_URL) throw new Error('請設定 DATABASE_URL')
const { pool, db } = connectDatabase(process.env.DATABASE_URL)
try {
  await db.transaction(async (tx) => {
    await tx.insert(dialect).values([{ id: 'sixian', name: '四縣腔' }, { id: 'hailu', name: '海陸腔' }]).onConflictDoNothing()
    await tx.insert(scenario).values(scenarios.map((entry, position) => ({ ...entry, position }))).onConflictDoNothing()
    await tx.insert(vocab).values(words.map(({ forms, ...word }, position) => ({
      ...word, position, reviewStatus: verified, sourceUrl: forms[0].sourceUrl,
    }))).onConflictDoNothing()
    await tx.insert(vocabDialect).values(words.flatMap(({ id, forms }) => forms.map((form) => ({
      vocabId: id, dialectId: form.dialectId, term: form.term, pinyin: form.pinyin,
      exampleHakka: form.exampleHakka, exampleMandarin: form.exampleMandarin, audioUrl: form.audioUrl,
      exampleAudioUrl: form.exampleAudioUrl, sourceUrl: form.sourceUrl, license, reviewStatus: verified,
    })))).onConflictDoNothing()

    for (const [position, { wordIds, ...entry }] of lessons.entries()) {
      const focus = sourceWords.get(wordIds[0])!
      const media = focus.forms.flatMap((form) => form.exampleAudioUrl && form.exampleMandarin && form.exampleHakka && form.duration
        ? [{ dialectId: form.dialectId, kind: 'audio' as const, url: form.exampleAudioUrl, license, sourceUrl: form.sourceUrl,
          captions: [{ start: 0, end: form.duration, hakka: form.exampleHakka, mandarin: form.exampleMandarin }] }]
        : [])
      const [created] = await tx.insert(lesson).values({
        ...entry, position, media, sourceUrl: focus.forms[0]?.sourceUrl ?? dictionary, reviewStatus: verified,
      }).onConflictDoNothing().returning({ id: lesson.id })
      if (!created) continue

      await tx.insert(lessonVocab).values(wordIds.map((vocabId, index) => ({ lessonId: entry.id, vocabId, position: index })))
      const refs = await tx.select().from(vocabDialect).where(inArray(vocabDialect.vocabId, wordIds))
      for (const [index, vocabId] of wordIds.entries()) {
        const word = sourceWords.get(vocabId)!
        const others = words.filter((item) => item.id !== vocabId)
        const options = [0, 1, 2].map((step) => others[(position * 3 + index + step) % others.length].meaning)
        options.splice((position + index) % 4, 0, word.meaning)
        for (const kind of ['vocabulary', 'listening', 'speech'] as const) {
          const itemId = `${entry.id}-${vocabId}-${kind}`
          const prompt = {
            listening: '聽完錄音後，選出正確的華語意思。',
            vocabulary: '這個客語詞的華語意思是什麼？',
            speech: '聽完示範，再跟著說一次。',
          }[kind]
          const terms = [...new Set(word.forms.map((form) => form.term))]
          await tx.insert(practiceItem).values({
            id: itemId, lessonId: entry.id, vocabId, kind, position: position * 10 + index, prompt,
            options: kind === 'speech' ? [] : options, answer: kind === 'speech' ? null : word.meaning,
            explanation: `「${terms.join('／')}」的華語意思是「${word.meaning}」。`,
          })
          await tx.insert(practiceReference).values(refs.filter((form) => form.vocabId === vocabId)
            .map((form) => ({ practiceItemId: itemId, vocabDialectId: form.id })))
        }
      }
    }
  })
  console.log('種子教材已就緒')
} finally {
  await pool.end()
}
