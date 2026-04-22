import React, { useEffect, useMemo, useState } from 'react'
import { LinearGradient } from 'expo-linear-gradient'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'

import essaySource from './data/essaySource.json'
import longEssaySource from './data/longEssaySource.json'
import complexEssaySource from './data/complexEssaySource.json'
import shortHelpers from './data/rovidKiegeszitoSegedFogalmazasV2.json'
import longHelpers from './data/hosszuKiegeszitoSegedFogalmazasV2.json'
import complexHelpers from './data/komplexKiegeszitoSegedFogalmazasV2.json'

const API_BASE_URL = 'https://toritanulobackend-1.onrender.com'
const AUTH_STORAGE_KEY = 'toritanulo-mobile-auth'

const colors = {
  ink: '#101828',
  navy: '#0f172a',
  navy2: '#1f2a44',
  muted: '#667085',
  paper: '#eef3ff',
  paper2: '#f8fafc',
  card: '#ffffff',
  panelSoft: '#f8faff',
  line: 'rgba(15, 23, 42, 0.08)',
  primary: '#5b6cff',
  primary2: '#7d8bff',
  accent: '#ffb84d',
  green: '#1f8a5b',
  greenDark: '#14543a',
  amber: '#c77a14',
  rose: '#cf4d70',
  blue: '#3b82f6',
}

const navItems = [
  { key: 'home', label: 'Kezdőlap' },
  { key: 'learn', label: 'Tanulás' },
  { key: 'tests', label: 'Tesztek' },
  { key: 'essays', label: 'Esszék' },
  { key: 'profile', label: 'Profil' },
]

function pick(obj, keys, fallback = null) {
  for (const key of keys) {
    if (obj?.[key] !== undefined && obj?.[key] !== null) return obj[key]
  }
  return fallback
}

function normalizeText(value = '') {
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function getContentWords(value = '') {
  return normalizeText(value)
    .split(' ')
    .filter((word) => word.length >= 4 && !['mint', 'volt', 'utan', 'elott', 'kozott', 'soran'].includes(word))
}

function helperMap(source) {
  const entries = Array.isArray(source?.entries)
    ? source.entries
    : [...(source?.korszakokon_ativelo || []), ...(source?.osszehasonlito || [])]

  return entries.reduce((map, item) => {
    map[item.id] = item
    return map
  }, {})
}

const shortHelperById = helperMap(shortHelpers)
const longHelperById = helperMap(longHelpers)
const complexHelperById = helperMap(complexHelpers)

const shortEssays = (essaySource.entries || []).map((item, index) => ({
  ...item,
  id: item.id || `short-${index}`,
  title: item.tema || item.theme || item.id || `Rövid esszé ${index + 1}`,
  subtitle: item.era || item.exam || 'Rövid esszé',
  helper: shortHelperById[item.id] || null,
}))

const longEssays = (longEssaySource.entries || []).map((item, index) => ({
  ...item,
  id: item.id || `long-${index}`,
  title: item.tema || item.theme || item.id || `Hosszú esszé ${index + 1}`,
  subtitle: item.era || item.exam || 'Hosszú esszé',
  helper: longHelperById[item.id] || null,
}))

const complexEssays = (complexEssaySource.entries || []).map((item, index) => ({
  ...item,
  id: item.id || `complex-${index}`,
  title: item.theme || item.tema || item.id || `Komplex esszé ${index + 1}`,
  subtitle: item.complexType === 'osszehasonlito' ? 'Összehasonlító' : 'Korszakokon átívelő',
  helper: complexHelperById[item.id] || null,
}))

function analyzeDraft(topic, draft, mode) {
  const normalizedDraft = normalizeText(draft)
  const keys =
    mode === 'complex'
      ? ['required_axes', 'required_concepts', 'required_people', 'required_dates', 'required_places']
      : ['important_time', 'important_space', 'important_people', 'important_concepts', 'causes', 'processes', 'consequences']

  const rows = keys.map((key) => {
    const values = topic[key] || []
    const used = values.filter((value) => {
      const words = getContentWords(value)
      if (!words.length) return false
      const target = Math.min(words.length, words.length > 5 ? 3 : 2)
      return words.filter((word) => normalizedDraft.includes(word)).length >= target
    })

    return {
      key,
      label: key.replace(/_/g, ' '),
      total: values.length,
      used: used.length,
      covered: values.length === 0 || used.length >= Math.min(values.length, 1),
      missing: values.filter((value) => !used.includes(value)).slice(0, 3),
    }
  })

  const completion = rows.length ? Math.round((rows.filter((row) => row.covered).length / rows.length) * 100) : 0

  return {
    rows,
    completion,
    wordCount: normalizedDraft ? normalizedDraft.split(' ').length : 0,
  }
}

export default function App() {
  const [screen, setScreen] = useState('login')
  const [history, setHistory] = useState([])
  const [auth, setAuth] = useState(null)
  const [selected, setSelected] = useState(null)
  const [message, setMessage] = useState('')
  const [booting, setBooting] = useState(true)

  useEffect(() => {
    let alive = true
    AsyncStorage.getItem(AUTH_STORAGE_KEY)
      .then((raw) => {
        if (!alive || !raw) return
        const savedAuth = JSON.parse(raw)
        if (savedAuth?.token) {
          setAuth(savedAuth)
          setScreen('home')
        }
      })
      .catch(() => {})
      .finally(() => alive && setBooting(false))

    return () => {
      alive = false
    }
  }, [])

  async function applyAuth(data) {
    setAuth(data)
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data))
  }

  function go(nextScreen, payload = null) {
    setHistory((items) => [...items, { screen, selected }])
    setSelected(payload)
    setMessage('')
    setScreen(nextScreen)
  }

  function replace(nextScreen, payload = null) {
    setSelected(payload)
    setMessage('')
    setScreen(nextScreen)
  }

  function back() {
    const previous = history[history.length - 1]
    if (!previous) return
    setHistory((items) => items.slice(0, -1))
    setSelected(previous.selected)
    setMessage('')
    setScreen(previous.screen)
  }

  async function logout() {
    setAuth(null)
    await AsyncStorage.removeItem(AUTH_STORAGE_KEY)
    setHistory([])
    setSelected(null)
    setScreen('login')
  }

  async function api(path, options = {}) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}),
        ...(options.headers || {}),
      },
    })

    let data = null
    try {
      data = await response.json()
    } catch {
      data = null
    }

    if (!response.ok) {
      throw new Error(data?.message || data?.title || `HTTP ${response.status}`)
    }

    return data
  }

  const common = { auth, api, go, replace, back, logout, selected, message, setMessage }

  if (booting) {
    return (
      <SafeAreaView style={styles.safe}>
        <State loading />
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.paper} />
      {screen !== 'login' ? (
        <LinearGradient colors={[colors.navy, colors.navy2, '#253761']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.topbar}>
          <View>
            <Text style={styles.brand}>Töritanuló</Text>
            <Text style={styles.brandSub}>{auth?.fullName || auth?.username}</Text>
          </View>
          {history.length ? <IconButton label="Vissza" onPress={back} /> : <IconButton label="Kilépés" onPress={logout} />}
        </LinearGradient>
      ) : null}

      <View style={styles.body}>
        {screen === 'login' && <LoginScreen {...common} setAuth={applyAuth} />}
        {screen === 'home' && <HomeScreen {...common} />}
        {screen === 'learn' && <LearnScreen {...common} />}
        {screen === 'tetelDetail' && <TetelDetailScreen {...common} />}
        {screen === 'tests' && <TestsScreen {...common} />}
        {screen === 'quizTopics' && <QuizTopicsScreen {...common} />}
        {screen === 'quizTests' && <QuizTestsScreen {...common} />}
        {screen === 'quizPlay' && <QuizPlayScreen {...common} />}
        {screen === 'essays' && <EssaysScreen {...common} />}
        {screen === 'essayList' && <EssayListScreen {...common} />}
        {screen === 'essayDetail' && <EssayDetailScreen {...common} />}
        {screen === 'profile' && <ProfileScreen {...common} />}
        {screen === 'admin' && <AdminScreen {...common} />}
      </View>

      {screen !== 'login' ? <BottomNav active={screen} go={replace} /> : null}
    </SafeAreaView>
  )
}

function LoginScreen({ setAuth, replace, setMessage, message }) {
  const [username, setUsername] = useState('balazs')
  const [password, setPassword] = useState('balazs123')
  const [loading, setLoading] = useState(false)

  async function submit() {
    setLoading(true)
    setMessage('')
    try {
      const response = await fetch(`${API_BASE_URL}/api/Auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.message || 'Sikertelen bejelentkezés')
      await setAuth(data)
      replace('home')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <LinearGradient colors={['#0f172a', '#1f2a44', '#2f3f68']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.loginBg}>
      <ScrollView contentContainerStyle={styles.loginWrap}>
        <View style={styles.loginShowcase}>
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>T</Text>
          </View>
          <Text style={styles.logo}>Töritanuló</Text>
          <Text style={styles.loginTitle}>Mobil tanuló app</Text>
          <Text style={styles.loginText}>Ugyanaz a Render backend és Aiven adatbázis dolgozik alatta, mint a webes verzióban.</Text>
          <View style={styles.featureList}>
            <Text style={styles.featureItem}>Tételek, tesztek, esszék egy appban</Text>
            <Text style={styles.featureItem}>Éles backend: toritanulobackend-1</Text>
          </View>
        </View>

        <View style={styles.loginCard}>
          <Text style={styles.loginBadge}>Biztonságos belépés</Text>
          <TextInput style={styles.input} value={username} onChangeText={setUsername} placeholder="Felhasználónév" autoCapitalize="none" />
          <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Jelszó" secureTextEntry />

          {message ? <Text style={styles.error}>{message}</Text> : null}
          <PrimaryButton title={loading ? 'Belépés...' : 'Belépés'} onPress={submit} disabled={loading} />
        </View>
      </ScrollView>
    </LinearGradient>
  )
}

function HomeScreen({ auth, go }) {
  const cards = [
    { screen: 'learn', kicker: 'Tanulás', title: 'Tételek és olvasás', text: 'Kereshető tétellista és mobilos tételolvasó.', meta: 'Hosszabb tanuláshoz', tone: colors.primary },
    { screen: 'tests', kicker: 'Tesztek', title: 'Napi gyors gyakorlás', text: 'Évszám, személy és kérdésbank jellegű gyakorlás.', meta: 'Pár perces körök', tone: colors.amber },
    { screen: 'essays', kicker: 'Esszék', title: 'Segédfogalmazások', text: 'Rövid, hosszú és komplex esszé felkészülés.', meta: 'Emelt felkészülés', tone: colors.rose },
    { screen: 'profile', kicker: 'Profil', title: 'Saját fiók', text: 'Felhasználói adatok és kijelentkezés.', meta: auth?.role || 'Tanuló', tone: colors.blue },
  ]

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <HeroPanel
        eyebrow="Kezdőlap"
        title={`Szia, ${auth?.username || 'tanuló'}!`}
        text="Folytasd az olvasást, indíts egy gyors tesztet, vagy lépj be az esszéfelkészítőbe. Minden fő útvonal egy érintésre van."
      />
      <View style={styles.statsRow}>
        <StatCard value="25 perc" label="Mai fókusz" />
        <StatCard value="3 út" label="Tanulási mód" />
      </View>
      <View style={styles.grid}>
        {cards.map((card) => (
          <HubTile key={card.screen} {...card} onPress={() => go(card.screen)} />
        ))}
      </View>
      {String(auth?.role).toLowerCase() === 'admin' ? (
        <Pressable style={styles.adminCard} onPress={() => go('admin')}>
          <Text style={styles.cardTitle}>Admin felület</Text>
          <Text style={styles.cardText}>Felhasználók listázása és admin ellenőrzés mobilról.</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  )
}

function LearnScreen({ api, go }) {
  const [items, setItems] = useState([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    api(`/api/Tetelek${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`)
      .then((data) => alive && setItems(Array.isArray(data) ? data : []))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [query])

  return (
    <View style={styles.flex}>
      <View style={styles.contentTop}>
        <MiniHero eyebrow="Tanulás" title="Tételek" text="A webes tételolvasó mobilos, kereshető változata." />
        <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="Keresés címben vagy tartalomban" />
      </View>
      <State loading={loading} error={error} />
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable style={styles.rowCard} onPress={() => go('tetelDetail', item)}>
            <Text style={styles.rowKicker}>{item.sorszam}. tétel</Text>
            <Text style={styles.rowTitle}>{item.cim}</Text>
            <Text style={styles.rowMeta}>{item.bekezdesDb || 0} bekezdés</Text>
          </Pressable>
        )}
      />
    </View>
  )
}

function TetelDetailScreen({ api, selected }) {
  const [tetel, setTetel] = useState(null)
  const [progress, setProgress] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all([
      api(`/api/Tetelek/${selected.id}`),
      api(`/api/TetelProgress/${selected.id}`).catch(() => null),
    ])
      .then(([tetelData, progressData]) => {
        if (!alive) return
        setTetel(tetelData)
        setProgress(progressData)
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [selected?.id])

  if (loading || error) return <State loading={loading} error={error} />

  const paragraphs = String(tetel?.tartalom || '').split(/\n+/).filter(Boolean)

  async function saveProgress(percent) {
    setSaving(true)
    try {
      const saved = await api(`/api/TetelProgress/${selected.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          haladasSzazalek: percent,
          lastPage: 1,
          scrollProgress: percent / 100,
          pageCount: Math.max(paragraphs.length, 1),
          completed: percent >= 100,
        }),
      })
      setProgress(saved)
    } catch (err) {
      Alert.alert('Mentés sikertelen', err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <MiniHero eyebrow={`${tetel?.sorszam}. tétel`} title={tetel?.cim} text="Mobilos olvasónézet, nagy sortávval és kártyás tördeléssel." />
      <View style={styles.progressPanel}>
        <InfoPill text={`${paragraphs.length || tetel?.bekezdesDb || 0} bekezdés`} />
        <Text style={styles.progressTitle}>Haladás: {progress?.haladasSzazalek || 0}%</Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.min(progress?.haladasSzazalek || 0, 100)}%` }]} />
        </View>
        <View style={styles.quickActions}>
          {[25, 50, 75, 100].map((value) => (
            <Pressable key={value} style={styles.quickChip} onPress={() => saveProgress(value)} disabled={saving}>
              <Text style={styles.quickChipText}>{value}%</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.readerCard}>
        {paragraphs.map((paragraph, index) => (
          <Text key={`${index}-${paragraph.slice(0, 8)}`} style={styles.paragraph}>
            {paragraph}
          </Text>
        ))}
      </View>
    </ScrollView>
  )
}

function TestsScreen({ go }) {
  const cards = [
    { type: 'evszam', title: 'Évszám tesztek', text: 'Kronológia, évszámok, korszakok.' },
    { type: 'szemely', title: 'Személy tesztek', text: 'Történelmi személyek és szerepek.' },
    { type: 'kerdesbank', title: 'Kérdésbank', text: 'Vegyes gyakorló kérdések.' },
    { type: 'nagy', title: 'Nagy tesztek', text: 'Hosszabb, összetettebb körök.' },
  ]

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <HeroPanel eyebrow="Gyakorlás" title="Tesztek" text="Évszámok, személyek, kérdésbank és nagyobb gyakorló körök egy mobilos tesztfolyamban." />
      {cards.map((card) => (
        <HubTile key={card.type} kicker="Teszt mód" title={card.title} text={card.text} meta="Témakör választással" tone={colors.amber} onPress={() => go('quizTopics', card)} />
      ))}
    </ScrollView>
  )
}

function QuizTopicsScreen({ api, go, selected }) {
  const [topics, setTopics] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    api('/api/quiz/temakorok')
      .then((data) => alive && setTopics(Array.isArray(data) ? data : []))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  return (
    <View style={styles.flex}>
      <View style={styles.contentTop}>
        <MiniHero eyebrow={selected.title} title="Témakörök" text="Válassz korszakot vagy témát, utána jönnek a tesztek." />
      </View>
      <State loading={loading} error={error} />
      <FlatList
        data={topics}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable style={styles.rowCard} onPress={() => go('quizTests', { topic: item, quizType: selected.type })}>
            <Text style={styles.rowTitle}>{item.nev || item.title}</Text>
            <Text style={styles.rowMeta}>{item.leiras || 'Témakör'} · {item.tesztDb || item.testCount || 0} teszt</Text>
          </Pressable>
        )}
      />
    </View>
  )
}

function QuizTestsScreen({ api, go, selected }) {
  const [tests, setTests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    const topicId = selected.topic.id
    api(`/api/quiz/tesztek?temakorId=${topicId}&tipus=${encodeURIComponent(selected.quizType)}`)
      .then((data) => alive && setTests(Array.isArray(data) ? data : []))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [selected?.topic?.id, selected?.quizType])

  return (
    <View style={styles.flex}>
      <View style={styles.contentTop}>
        <MiniHero eyebrow={selected.topic.nev} title="Válassz tesztet" text="A kérdések a backendből érkeznek, a kiértékelés mobilon történik." />
      </View>
      <State loading={loading} error={error} />
      <FlatList
        data={tests}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable style={styles.rowCard} onPress={() => go('quizPlay', { test: item, quizType: selected.quizType })}>
            <Text style={styles.rowTitle}>{item.title || item.cim}</Text>
            <Text style={styles.rowMeta}>{item.questionCount || item.kerdesDb || 0} kérdés · {item.difficulty || item.nehezseg || 'gyakorló'}</Text>
          </Pressable>
        )}
      />
    </View>
  )
}

function QuizPlayScreen({ api, selected }) {
  const [quiz, setQuiz] = useState(null)
  const [answers, setAnswers] = useState({})
  const [result, setResult] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [startedAt] = useState(Date.now())

  useEffect(() => {
    let alive = true
    api(`/api/quiz/tesztek/${selected.test.id}`)
      .then((data) => alive && setQuiz(data))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [selected?.test?.id])

  if (loading || error) return <State loading={loading} error={error} />

  const questions = quiz?.questions || quiz?.kerdesek || []

  function setAnswer(questionId, value) {
    setAnswers((old) => ({ ...old, [questionId]: value }))
  }

  function getOptions(question) {
    return question.options || question.valaszOpcioK || question.valaszOpciok || question.valaszopciok || []
  }

  function getAcceptedAnswers(question) {
    return question.acceptedAnswers || question.helyesValaszok || []
  }

  function localEvaluate() {
    let correct = 0
    questions.forEach((question, index) => {
      const id = question.id || index
      const answer = answers[id]
      const options = getOptions(question)
      const accepted = getAcceptedAnswers(question)
      const correctOption = options.find((option) => option.isCorrect || option.helyes)

      if (correctOption && String(answer) === String(correctOption.id)) correct += 1
      if (!correctOption && accepted.length) {
        const normalized = normalizeText(answer)
        if (accepted.some((item) => normalizeText(item.text || item.valaszSzoveg || item.normalized || item.normalizaltValasz) === normalized)) correct += 1
      }
    })

    return { correct, total: questions.length, percent: questions.length ? Math.round((correct / questions.length) * 100) : 0 }
  }

  async function finish() {
    setSubmitting(true)
    try {
      const attempt = await api('/api/quiz/probalkozasok/start', {
        method: 'POST',
        body: JSON.stringify({ tesztId: quiz.id || selected.test.id }),
      })

      const payload = {
        elteltMs: Date.now() - startedAt,
        valaszok: questions.map((question, index) => {
          const id = question.id || index
          const answer = answers[id]
          const options = getOptions(question)

          return {
            kerdesId: question.id,
            valaszSzoveg: options.length ? null : String(answer || ''),
            valaszJson: options.length ? Number(answer) : null,
          }
        }),
      }

      const submitResult = await api(`/api/quiz/probalkozasok/${attempt.id}/submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })

      const summary = submitResult.probalkozas || submitResult.Probalkozas
      const correct = summary?.helyesDb ?? summary?.HelyesDb ?? 0
      const total = summary?.osszesKerdesDb ?? summary?.OsszesKerdesDb ?? questions.length
      const points = summary?.pontszam ?? summary?.Pontszam ?? 0
      const maxPoints = summary?.maxPontszam ?? summary?.MaxPontszam ?? total

      setResult({
        correct,
        total,
        points,
        maxPoints,
        percent: maxPoints ? Math.round((points / maxPoints) * 100) : total ? Math.round((correct / total) * 100) : 0,
        backend: true,
        details: submitResult.kerdesEredmenyek || submitResult.KerdesEredmenyek || [],
      })
    } catch (err) {
      const fallback = localEvaluate()
      setResult({ ...fallback, backend: false, error: err.message })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <MiniHero eyebrow="Teszt" title={quiz?.title || quiz?.cim || selected.test.title} text={`${questions.length} kérdés · válaszolj végig, majd értékeld ki.`} />
      {questions.map((question, index) => {
        const id = question.id || index
        const options = getOptions(question)
        return (
          <View key={String(id)} style={styles.questionCard}>
            <Text style={styles.rowKicker}>{index + 1}. kérdés</Text>
            <Text style={styles.questionText}>{question.text || question.kerdesSzoveg || question.questionText}</Text>
            {options.length ? (
              options.map((option) => (
                <Pressable
                  key={String(option.id)}
                  style={[styles.option, String(answers[id]) === String(option.id) && styles.optionActive]}
                  onPress={() => setAnswer(id, option.id)}
                >
                  <Text style={styles.optionText}>{option.text || option.valaszSzoveg}</Text>
                </Pressable>
              ))
            ) : (
              <TextInput style={styles.input} value={answers[id] || ''} onChangeText={(value) => setAnswer(id, value)} placeholder="Válasz" />
            )}
          </View>
        )
      })}
      <PrimaryButton title={submitting ? 'Beküldés...' : 'Beküldés és kiértékelés'} onPress={finish} disabled={submitting} />
      {result ? (
        <View style={styles.resultCard}>
          <Text style={styles.resultScore}>{result.percent}%</Text>
          <Text style={styles.cardText}>
            {result.correct} / {result.total} helyes válasz
            {result.points !== undefined ? ` · ${result.points}/${result.maxPoints} pont` : ''}
          </Text>
          <Text style={styles.cardText}>{result.backend ? 'Backend próbálkozásként mentve.' : `Helyi kiértékelés: ${result.error}`}</Text>
          {result.details?.slice(0, 5).map((item) => (
            <Text key={String(item.kerdesId || item.KerdesId)} style={styles.cardText}>
              {item.helyes || item.Helyes ? '✓' : '×'} {item.helyesValaszOsszegzes || item.HelyesValaszOsszegzes}
            </Text>
          ))}
        </View>
      ) : null}
    </ScrollView>
  )
}

function EssaysScreen({ go }) {
  const cards = [
    { mode: 'short', title: 'Rövid esszék', text: `${shortEssays.length} téma minimum válaszokkal és segédfogalmazással.` },
    { mode: 'long', title: 'Hosszú esszék', text: `${longEssays.length} nagyobb téma szerkezeti bontással.` },
    { mode: 'complex', title: 'Komplex esszék', text: `${complexEssays.length} összehasonlító és átívelő téma.` },
  ]

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <HeroPanel eyebrow="Esszék" title="Esszé felkészítő" text="Rövid, hosszú és komplex feladatok mobilos segédfogalmazással és saját vázlat elemzéssel." />
      {cards.map((card) => (
        <HubTile key={card.mode} kicker="Esszé mód" title={card.title} text={card.text} meta="Segéddel és elemzéssel" tone={card.mode === 'short' ? colors.primary : card.mode === 'long' ? colors.rose : colors.amber} onPress={() => go('essayList', card)} />
      ))}
    </ScrollView>
  )
}

function EssayListScreen({ go, selected }) {
  const [query, setQuery] = useState('')
  const list = selected.mode === 'short' ? shortEssays : selected.mode === 'long' ? longEssays : complexEssays
  const filtered = list.filter((item) => normalizeText(`${item.title} ${item.subtitle} ${item.prompt || ''}`).includes(normalizeText(query)))

  return (
    <View style={styles.flex}>
      <View style={styles.contentTop}>
        <MiniHero eyebrow="Esszék" title={selected.title} text="Kereshető, mobilos témalista." />
        <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="Keresés esszék között" />
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable style={styles.rowCard} onPress={() => go('essayDetail', { topic: item, mode: selected.mode })}>
            <Text style={styles.rowTitle}>{item.title}</Text>
            <Text style={styles.rowMeta}>{item.subtitle}</Text>
          </Pressable>
        )}
      />
    </View>
  )
}

function EssayDetailScreen({ selected }) {
  const [draft, setDraft] = useState('')
  const topic = selected.topic
  const analysis = useMemo(() => analyzeDraft(topic, draft, selected.mode), [topic, draft, selected.mode])
  const helperText = topic.helper?.helper_essay || topic.helper?.expanded_helper_essay || topic.helper?.minimum_answer || topic.minimum_answer || topic.minimum_answer_focus

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <MiniHero eyebrow={topic.subtitle} title={topic.title} text="Olvasd át a mintát, írj saját vázlatot, majd nézd meg a fedettséget." />
      {topic.prompt ? <Text style={styles.lead}>{topic.prompt}</Text> : null}
      {helperText ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Segédfogalmazás</Text>
          <Text style={styles.paragraph}>{helperText}</Text>
        </View>
      ) : null}
      <Text style={styles.sectionTitle}>Saját vázlat</Text>
      <TextInput
        style={styles.textarea}
        value={draft}
        onChangeText={setDraft}
        placeholder="Írd ide a saját esszévázlatodat..."
        multiline
      />
      <View style={styles.resultCard}>
        <Text style={styles.resultScore}>{analysis.completion}%</Text>
        <Text style={styles.cardText}>{analysis.wordCount} szó · automatikus mobilos visszajelzés</Text>
      </View>
      {analysis.rows.map((row) => (
        <View key={row.key} style={styles.checkRow}>
          <Text style={styles.checkTitle}>{row.label}</Text>
          <Text style={styles.rowMeta}>{row.used}/{row.total} elem</Text>
          {row.missing.length ? <Text style={styles.cardText}>Hiányzik például: {row.missing.join(', ')}</Text> : null}
        </View>
      ))}
    </ScrollView>
  )
}

function ProfileScreen({ auth, logout, go }) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>Profil</Text>
      <Text style={styles.h1}>{auth?.fullName || auth?.username}</Text>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Fiók adatok</Text>
        <Text style={styles.cardText}>Felhasználónév: {auth?.username}</Text>
        <Text style={styles.cardText}>Szerepkör: {auth?.role}</Text>
      </View>
      {String(auth?.role).toLowerCase() === 'admin' ? <PrimaryButton title="Admin felület" onPress={() => go('admin')} /> : null}
      <SecondaryButton title="Kijelentkezés" onPress={logout} />
    </ScrollView>
  )
}

function AdminScreen({ api }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    username: '',
    email: '',
    fullName: '',
    password: '',
  })

  async function loadUsers(alive = true) {
    setLoading(true)
    try {
      const data = await api('/api/Users')
      if (alive) {
        setUsers(Array.isArray(data) ? data : [])
        setError('')
      }
    } catch (err) {
      if (alive) setError(err.message)
    } finally {
      if (alive) setLoading(false)
    }
  }

  useEffect(() => {
    let alive = true
    loadUsers(alive)
    return () => {
      alive = false
    }
  }, [])

  async function createUser() {
    if (!form.username || !form.email || !form.password) {
      Alert.alert('Hiányzó adat', 'Felhasználónév, email és jelszó kötelező.')
      return
    }

    setSaving(true)
    try {
      await api('/api/Users', {
        method: 'POST',
        body: JSON.stringify({
          username: form.username,
          email: form.email,
          fullName: form.fullName,
          password: form.password,
          isActive: true,
        }),
      })
      setForm({ username: '', email: '', fullName: '', password: '' })
      await loadUsers(true)
    } catch (err) {
      Alert.alert('Létrehozás sikertelen', err.message)
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(user) {
    setSaving(true)
    try {
      await api(`/api/Users/${user.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          isActive: !user.isActive,
        }),
      })
      await loadUsers(true)
    } catch (err) {
      Alert.alert('Módosítás sikertelen', err.message)
    } finally {
      setSaving(false)
    }
  }

  async function resetPassword(user) {
    setSaving(true)
    try {
      await api(`/api/Users/${user.id}/password`, {
        method: 'PUT',
        body: JSON.stringify({ newPassword: 'balazs123' }),
      })
      Alert.alert('Jelszó módosítva', `${user.username} új jelszava: balazs123`)
    } catch (err) {
      Alert.alert('Jelszócsere sikertelen', err.message)
    } finally {
      setSaving(false)
    }
  }

  async function deleteUser(user) {
    setSaving(true)
    try {
      await api(`/api/Users/${user.id}`, { method: 'DELETE' })
      await loadUsers(true)
    } catch (err) {
      Alert.alert('Törlés sikertelen', err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <View style={styles.flex}>
      <View style={styles.contentTop}>
        <MiniHero eyebrow="Admin" title="Felhasználók" text="Mobilos admin kezelés: létrehozás, aktív állapot, jelszócsere és törlés." />
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Új tanuló</Text>
          <TextInput style={styles.input} value={form.username} onChangeText={(username) => setForm((old) => ({ ...old, username }))} placeholder="Felhasználónév" autoCapitalize="none" />
          <TextInput style={styles.input} value={form.email} onChangeText={(email) => setForm((old) => ({ ...old, email }))} placeholder="Email" autoCapitalize="none" />
          <TextInput style={styles.input} value={form.fullName} onChangeText={(fullName) => setForm((old) => ({ ...old, fullName }))} placeholder="Teljes név" />
          <TextInput style={styles.input} value={form.password} onChangeText={(password) => setForm((old) => ({ ...old, password }))} placeholder="Jelszó" secureTextEntry />
          <PrimaryButton title={saving ? 'Mentés...' : 'Felhasználó létrehozása'} onPress={createUser} disabled={saving} />
        </View>
      </View>
      <State loading={loading} error={error} />
      <FlatList
        data={users}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.rowCard}>
            <Text style={styles.rowTitle}>{item.username}</Text>
            <Text style={styles.rowMeta}>{item.fullName || item.email} · {item.role} · {item.isActive ? 'aktív' : 'inaktív'}</Text>
            <View style={styles.adminActions}>
              <Pressable style={styles.smallAction} onPress={() => toggleActive(item)} disabled={saving}>
                <Text style={styles.smallActionText}>{item.isActive ? 'Inaktiválás' : 'Aktiválás'}</Text>
              </Pressable>
              <Pressable style={styles.smallAction} onPress={() => resetPassword(item)} disabled={saving}>
                <Text style={styles.smallActionText}>Jelszó: balazs123</Text>
              </Pressable>
              <Pressable style={[styles.smallAction, styles.dangerAction]} onPress={() => deleteUser(item)} disabled={saving}>
                <Text style={[styles.smallActionText, styles.dangerText]}>Törlés</Text>
              </Pressable>
            </View>
          </View>
        )}
      />
    </View>
  )
}

function BottomNav({ active, go }) {
  return (
    <View style={styles.bottomNav}>
      {navItems.map((item) => (
        <Pressable key={item.key} style={[styles.navItem, active === item.key && styles.navItemActive]} onPress={() => go(item.key)}>
          <Text style={[styles.navText, active === item.key && styles.navTextActive]}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

function HeroPanel({ eyebrow, title, text }) {
  return (
    <LinearGradient colors={[colors.navy, '#1d2945', '#253761']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroPanel}>
      <View style={styles.heroGlow} />
      <Text style={styles.heroEyebrow}>{eyebrow}</Text>
      <Text style={styles.heroTitle}>{title}</Text>
      <Text style={styles.heroText}>{text}</Text>
    </LinearGradient>
  )
}

function MiniHero({ eyebrow, title, text }) {
  return (
    <View style={styles.miniHero}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.h1}>{title}</Text>
      {text ? <Text style={styles.lead}>{text}</Text> : null}
    </View>
  )
}

function StatCard({ value, label }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  )
}

function HubTile({ kicker, title, text, meta, tone, onPress }) {
  return (
    <Pressable style={styles.hubTile} onPress={onPress}>
      <LinearGradient colors={['rgba(255,255,255,0.98)', '#f7f9ff']} style={styles.hubTileInner}>
        <View style={[styles.hubAccent, { backgroundColor: tone }]} />
        <Text style={[styles.hubKicker, { color: tone }]}>{kicker}</Text>
        <Text style={styles.hubTitle}>{title}</Text>
        <Text style={styles.hubText}>{text}</Text>
        {meta ? <Text style={styles.hubMeta}>{meta}</Text> : null}
      </LinearGradient>
    </Pressable>
  )
}

function State({ loading, error }) {
  if (loading) {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={colors.green} />
        <Text style={styles.stateText}>Betöltés...</Text>
      </View>
    )
  }

  if (error) {
    return (
      <View style={styles.state}>
        <Text style={styles.error}>{error}</Text>
      </View>
    )
  }

  return null
}

function PrimaryButton({ title, onPress, disabled }) {
  return (
    <Pressable style={[styles.primaryButton, disabled && styles.disabled]} onPress={onPress} disabled={disabled}>
      <Text style={styles.primaryButtonText}>{title}</Text>
    </Pressable>
  )
}

function SecondaryButton({ title, onPress }) {
  return (
    <Pressable style={styles.secondaryButton} onPress={onPress}>
      <Text style={styles.secondaryButtonText}>{title}</Text>
    </Pressable>
  )
}

function IconButton({ label, onPress }) {
  return (
    <Pressable style={styles.iconButton} onPress={onPress}>
      <Text style={styles.iconButtonText}>{label}</Text>
    </Pressable>
  )
}

function InfoPill({ text }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.paper,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  body: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topbar: {
    minHeight: 82,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#0f172a',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  brand: {
    color: '#ffffff',
    fontSize: 23,
    fontWeight: '900',
  },
  brandSub: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    marginTop: 2,
  },
  content: {
    padding: 18,
    paddingBottom: 108,
    backgroundColor: colors.paper,
  },
  contentTop: {
    padding: 18,
    paddingBottom: 8,
  },
  loginWrap: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  loginBg: {
    flex: 1,
  },
  loginShowcase: {
    marginBottom: 18,
  },
  loginCard: {
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.68)',
    borderRadius: 26,
    padding: 18,
    shadowColor: '#081f3f',
    shadowOpacity: 0.24,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 20 },
    elevation: 12,
  },
  brandMark: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    marginBottom: 14,
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  brandMarkText: {
    color: '#fff',
    fontSize: 25,
    fontWeight: '900',
  },
  logo: {
    fontSize: 38,
    fontWeight: '900',
    color: '#ffffff',
    marginBottom: 8,
  },
  loginTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#ffffff',
  },
  loginText: {
    color: 'rgba(255,255,255,0.76)',
    fontSize: 16,
    lineHeight: 23,
    marginVertical: 18,
  },
  loginBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(91,108,255,0.14)',
    color: colors.primary,
    fontWeight: '900',
    marginBottom: 16,
  },
  featureList: {
    gap: 10,
  },
  featureItem: {
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.10)',
    color: 'rgba(255,255,255,0.88)',
    fontWeight: '800',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  eyebrow: {
    color: colors.green,
    fontSize: 13,
    textTransform: 'uppercase',
    fontWeight: '800',
    marginBottom: 8,
  },
  h1: {
    color: colors.ink,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900',
    marginBottom: 12,
  },
  lead: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 18,
  },
  heroPanel: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 28,
    padding: 22,
    marginBottom: 14,
    shadowColor: '#0f172a',
    shadowOpacity: 0.20,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 10,
  },
  heroGlow: {
    position: 'absolute',
    right: -42,
    top: -30,
    width: 130,
    height: 130,
    borderRadius: 70,
    backgroundColor: 'rgba(255,184,77,0.22)',
  },
  heroEyebrow: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    textTransform: 'uppercase',
    fontWeight: '900',
    marginBottom: 10,
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 31,
    lineHeight: 37,
    fontWeight: '900',
    marginBottom: 10,
  },
  heroText: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 16,
    lineHeight: 24,
  },
  miniHero: {
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 24,
    padding: 18,
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
    padding: 15,
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  statValue: {
    color: colors.primary,
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  hubTile: {
    marginBottom: 13,
    shadowColor: '#0f172a',
    shadowOpacity: 0.09,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  hubTileInner: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    minHeight: 132,
  },
  hubAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
  },
  hubKicker: {
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  hubTitle: {
    color: colors.ink,
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '900',
    marginBottom: 8,
  },
  hubText: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 12,
  },
  hubMeta: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    color: colors.ink,
    fontWeight: '800',
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(15,23,42,0.05)',
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 10,
    marginTop: 6,
  },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(91,108,255,0.18)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 15,
    color: colors.ink,
    fontSize: 16,
    marginBottom: 12,
    shadowColor: '#10233f',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
  },
  textarea: {
    minHeight: 150,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    padding: 14,
    color: colors.ink,
    fontSize: 16,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  grid: {
    gap: 12,
  },
  card: {
    position: 'relative',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    marginBottom: 12,
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  adminCard: {
    backgroundColor: '#fff8e8',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#efd39c',
    padding: 16,
    marginTop: 12,
  },
  cardStripe: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
  },
  cardTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 6,
  },
  cardText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  list: {
    paddingHorizontal: 18,
    paddingBottom: 108,
  },
  rowCard: {
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  rowKicker: {
    color: colors.green,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 4,
  },
  rowTitle: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 23,
  },
  rowMeta: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 5,
  },
  paragraph: {
    color: colors.ink,
    fontSize: 16,
    lineHeight: 27,
    marginBottom: 16,
  },
  readerCard: {
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  questionCard: {
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#0f172a',
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 9 },
    elevation: 4,
  },
  questionText: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 24,
    marginBottom: 12,
  },
  option: {
    borderWidth: 1,
    borderColor: 'rgba(91,108,255,0.14)',
    borderRadius: 16,
    padding: 12,
    marginTop: 8,
    backgroundColor: '#fbfaf7',
  },
  optionActive: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(91,108,255,0.12)',
  },
  optionText: {
    color: colors.ink,
    fontSize: 15,
  },
  resultCard: {
    backgroundColor: 'rgba(91,108,255,0.12)',
    borderRadius: 22,
    padding: 16,
    marginVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(91,108,255,0.18)',
  },
  resultScore: {
    color: colors.primary,
    fontSize: 34,
    fontWeight: '900',
  },
  checkRow: {
    backgroundColor: colors.card,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 10,
  },
  checkTitle: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  progressPanel: {
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    marginBottom: 14,
  },
  progressTitle: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '900',
    marginTop: 4,
    marginBottom: 10,
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(91,108,255,0.12)',
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(91,108,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(91,108,255,0.18)',
  },
  quickChipText: {
    color: colors.primary,
    fontWeight: '900',
  },
  adminActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  smallAction: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(91,108,255,0.18)',
    backgroundColor: 'rgba(91,108,255,0.10)',
  },
  smallActionText: {
    color: colors.primary,
    fontWeight: '900',
    fontSize: 12,
  },
  dangerAction: {
    borderColor: 'rgba(207,77,112,0.24)',
    backgroundColor: 'rgba(207,77,112,0.10)',
  },
  dangerText: {
    color: colors.rose,
  },
  pill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(91,108,255,0.13)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    marginBottom: 16,
  },
  pillText: {
    color: colors.primary,
    fontWeight: '800',
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 10,
    shadowColor: colors.primary,
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '900',
  },
  secondaryButton: {
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryButtonText: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '900',
  },
  iconButton: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  iconButtonText: {
    color: '#ffffff',
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.55,
  },
  bottomNav: {
    minHeight: 78,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: 'rgba(255,255,255,0.98)',
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 10,
    shadowColor: '#0f172a',
    shadowOpacity: 0.10,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: -8 },
    elevation: 12,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    minHeight: 48,
  },
  navItemActive: {
    backgroundColor: 'rgba(91,108,255,0.13)',
  },
  navText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '800',
  },
  navTextActive: {
    color: colors.primary,
  },
  state: {
    padding: 18,
    alignItems: 'center',
  },
  stateText: {
    color: colors.muted,
    marginTop: 8,
  },
  error: {
    color: '#b00020',
    fontWeight: '700',
    marginBottom: 12,
  },
})
