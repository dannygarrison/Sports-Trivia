import { lazy, Suspense, useEffect } from "react"
import { Routes, Route, Navigate, useLocation } from "react-router-dom"
import Nav from "./Nav.jsx"
import Home from "./Home.jsx"
import BannerAd from "./BannerAd.jsx"
import useAdSense from "./useAdSense"

const NFLCollegeTrivia = lazy(() => import("./NFLCollegeTrivia.jsx"))
const NFLChain = lazy(() => import("./NFLChain.jsx"))
const NFLGrid = lazy(() => import("./NFLGrid.jsx"))
const LeagueWinner = lazy(() => import("./LeagueWinner.jsx"))
const DailyCrossword = lazy(() => import("./DailyCrossword.jsx"))
const UltimateXI = lazy(() => import("./UltimateXI.jsx"))
const ThrowbackRedraft = lazy(() => import("./ThrowbackRedraft.jsx"))
const SlimeSoccer = lazy(() => import("./SlimeSoccer.jsx"))
const PrivacyPolicy = lazy(() => import("./PrivacyPolicy.jsx"))

// Opening a game starts at the top of the page, not wherever the home page was scrolled to.
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

export default function App() {
  useAdSense()

  return (
    <div style={{ minHeight: "100vh", background: "#07070f", color: "#e8e8f0" }}>
      <ScrollToTop />
      <Nav />
      <main>
      <Suspense fallback={
        <div style={{
          minHeight: "100vh",
          background: "#07070f",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#ffffff40",
          fontFamily: "'Oswald', sans-serif",
          fontSize: 13,
          letterSpacing: 3,
          textTransform: "uppercase",
        }}>
          Loading...
        </div>
      }>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/games/nfl-college-trivia" element={<NFLCollegeTrivia />} />
          <Route path="/games/nfl-chain" element={<NFLChain />} />
          <Route path="/games/nfl-grid" element={<NFLGrid />} />
          <Route path="/games/league-winner" element={<LeagueWinner />} />
          <Route path="/games/fantasy-17-0" element={<Navigate to="/games/league-winner" replace />} />
          <Route path="/games/daily-crossword" element={<DailyCrossword />} />
          <Route path="/games/daily-midi" element={<Navigate to="/games/daily-crossword" replace />} />
          <Route path="/games/ultimate-xi" element={<UltimateXI />} />
          <Route path="/games/throwback-redraft" element={<ThrowbackRedraft />} />
          <Route path="/games/slime-soccer" element={<SlimeSoccer />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
        </Routes>
      </Suspense>
      </main>
      <BannerAd />
    </div>
  )
}
