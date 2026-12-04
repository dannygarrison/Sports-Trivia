import { lazy, Suspense } from "react"
import { Routes, Route } from "react-router-dom"
import Nav from "./Nav.jsx"
import Home from "./Home.jsx"
import BannerAd from "./BannerAd.jsx"
import useAdSense from "./useAdSense"

const NFLCollegeTrivia = lazy(() => import("./NFLCollegeTrivia.jsx"))
const NFLChain = lazy(() => import("./NFLChain.jsx"))
const WhoHasMore = lazy(() => import("./WhoHasMore.jsx"))
const DraftClassQuiz = lazy(() => import("./DraftClassQuiz.jsx"))
const WhoWoreIt = lazy(() => import("./WhoWoreIt.jsx"))
const NFLCareerPath = lazy(() => import("./NFLCareerPath.jsx"))
const NFLGrid = lazy(() => import("./NFLGrid.jsx"))
const UniformDesigner = lazy(() => import("./UniformDesigner.jsx"))
const SlimeSoccer = lazy(() => import("./SlimeSoccer.jsx"))
const PrivacyPolicy = lazy(() => import("./PrivacyPolicy.jsx"))

export default function App() {
  useAdSense()

  return (
    <div style={{ minHeight: "100vh", background: "#07070f", color: "#e8e8f0" }}>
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
          <Route path="/games/who-has-more" element={<WhoHasMore />} />
          <Route path="/games/draft-class-quiz" element={<DraftClassQuiz />} />
          <Route path="/games/who-wore-it" element={<WhoWoreIt />} />
          <Route path="/games/nfl-career-path" element={<NFLCareerPath />} />
          <Route path="/games/nfl-grid" element={<NFLGrid />} />
          <Route path="/games/uniform-designer" element={<UniformDesigner />} />
          <Route path="/games/slime-soccer" element={<SlimeSoccer />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
        </Routes>
      </Suspense>
      </main>
      <BannerAd />
    </div>
  )
}
