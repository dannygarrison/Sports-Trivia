import { useState, useRef, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { usePlayCount } from "./usePlayCount.jsx";
import { PLAYERS } from "./almaMatersPlayers.js";

const POS_COLORS = {
  QB:"#e74c3c", RB:"#e67e22", WR:"#d4ac0d", TE:"#27ae60", FB:"#e67e22",
  LB:"#8e44ad", S:"#0097a7", CB:"#bf360c", DE:"#1565c0", DT:"#6a1b9a", DL:"#1565c0", OL:"#546e7a", K:"#78909c", P:"#78909c", LS:"#78909c",
};




// Players come from almaMatersPlayers.js, rebuilt every week from nflverse data by scripts/nfl_data.py.


function normalize(s) {
  return s.toLowerCase()
    .replace(/university of /g,"").replace(/\buniversity\b/g,"")
    .replace(/\bcollege\b/g,"").replace(/\bstate\b/g,"st")
    .replace(/[^a-z0-9]/g,"").trim();
}
const ALIASES = {
  // Power conferences / well-known
  "usc":["southern california","southern cal"],"lsu":["louisiana state"],
  "smu":["southern methodist"],"tcu":["texas christian"],"byu":["brigham young"],
  "ole miss":["mississippi","miss"],"mississippi st":["miss state","miss st"],"miami fl":["miami florida","miami"],
  "miami oh":["miami ohio"],"unc":["north carolina"],"nc state":["north carolina state"],
  "pitt":["pittsburgh"],"penn st":["penn state"],"ohio st":["ohio state"],
  "michigan st":["michigan state"],"florida st":["florida state"],"utep":["texas el paso"],
  "bama":["alabama"],"roll tide":["alabama"],"cal":["california"],"cuse":["syracuse"],
  "chattanooga":["tennessee-chattanooga"],"utc":["tennessee-chattanooga"],
  "wvu":["west virginia"],"vt":["virginia tech"],"hokies":["virginia tech"],
  "wsu":["washington state"],"asu":["arizona state"],"csu":["colorado state"],
  "ksu":["kansas state"],"isu":["iowa state"],"bsu":["boise state"],
  "usu":["utah state"],"ndsu":["north dakota state"],
  "gt":["georgia tech"],"bc":["boston college"],
  "uconn":["connecticut"],"umass":["massachusetts"],
  "ecu":["east carolina"],
  // Florida schools
  "fau":["florida atlantic"],
  "fiu":["florida international","fiu"],
  "usf":["south florida"],
  "ucf":["central florida"],
  // Mid-American / Sun Belt / smaller programs
  "mtsu":["middle tennessee state","middle tennessee"],
  "niu":["northern illinois"],
  "wku":["western kentucky"],
  "ewu":["eastern washington"],
  "eiu":["eastern illinois"],
  "emu":["eastern michigan"],
  "cmu":["central michigan"],
  "wmu":["western michigan"],
  "sdsu":["south dakota state"],
  "mvsu":["mississippi valley state"],
  "uapb":["arkansas-pine bluff","arkansas pine bluff"],
  "utsa":["texas san antonio","ut san antonio"],"fsu":["florida state"],
  "minnesota state":["minnesota state-mankato"],"minnesota st":["minnesota state-mankato"],
  "mankato":["minnesota state-mankato"],
};
function checkAnswer(guess, colleges) {
  const g = normalize(guess);
  for (const college of colleges) {
    const c = normalize(college);
    if (g === c) return true;
    // startsWith match: allow only if the guess matches a full "word" prefix —
    // i.e. the character right after the match in the college name is not alphanumeric.
    // This prevents "alabama" from matching "alabama a&m" (normalizes to "alabamaam").
    if (c.startsWith(g) && g.length >= 4) {
      const nextChar = c[g.length];
      const isWordBoundary = nextChar === undefined || !/[a-z0-9]/.test(nextChar);
      if (isWordBoundary && !c.endsWith("st")) return true;
      if (isWordBoundary && c.endsWith("st") && g.endsWith("st")) return true;
    }
    // Alias match: each alias group defines a set of equivalent forms for one school
    for (const [key,variants] of Object.entries(ALIASES)) {
      const allForms = [normalize(key), ...variants.map(normalize)];
      // If guess matches any form in the group, AND college matches any form in the group
      if (allForms.includes(g) && allForms.includes(c)) return true;
    }
  }
  return false;
}

// Every school in the player list, for the type-ahead dropdown.
const ALL_SCHOOLS = [...new Set(PLAYERS.flatMap(p => p.colleges))].sort((a, b) => a.localeCompare(b));
const SCHOOL_COUNT = PLAYERS.reduce((m, p) => { p.colleges.forEach(c => m[c] = (m[c] || 0) + 1); return m; }, {});
function suggestSchools(text) {
  const q = text.toLowerCase().replace(/[^a-z0-9& ]/g, "").trim();
  if (q.length < 2) return [];
  const scored = [];
  for (const school of ALL_SCHOOLS) {
    const s = school.toLowerCase();
    let rank = -1;
    if (s.startsWith(q)) rank = 0;                                  // "Mic" -> Michigan
    else if (s.split(/[\s\-(/]+/).some(w => w.startsWith(q))) rank = 1; // "Mic" -> Central Michigan
    if (rank >= 0) scored.push([rank, -(SCHOOL_COUNT[school] || 0), school]);
  }
  // Abbreviations like "osu" or "bama" point to their school too.
  for (const [key, variants] of Object.entries(ALIASES)) {
    if (!key.startsWith(q)) continue;
    for (const school of ALL_SCHOOLS) {
      if (variants.some(v => normalize(v) === normalize(school)) && !scored.some(x => x[2] === school))
        scored.push([2, -(SCHOOL_COUNT[school] || 0), school]);
    }
  }
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].localeCompare(b[2]));
  return scored.slice(0, 5).map(x => x[2]);
}

// Other players in the game who were drafted out of each school (their first listed school), for the
// "notable alum" hint. Transfers only count for the school they finished at.
const ALUMS_BY_SCHOOL = PLAYERS.reduce((m, p) => { const c = p.colleges[0]; if (c) (m[c] = m[c] || []).push(p.name); return m; }, {});

function shuffle(arr) {
  const a=[...arr];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  return a;
}

const SCHOOL_HINTS = {
  "Alabama":             { conference:"SEC", colors:["Red","White"], alums:["Julio Jones","Mark Ingram","Amari Cooper","Derrick Henry"] },
  "Alabama A&M":         { conference:"SWAC", colors:["Maroon","White"], alums:["Ahmad Bradshaw","Chimdi Chekwa"] },
  "Alabama State":       { conference:"SWAC", colors:["Black","Gold"], alums:["Trai Essex","Lawrence Sidbury"] },
  "Albany":              { conference:"CAA", colors:["Purple","Gold"], alums:["Will Blackmon","Jacquian Williams"] },
  "Alcorn State":        { conference:"SWAC", colors:["Purple","Gold"], alums:["Steve McNair","Tramon Williams"] },
  "Arizona":             { conference:"Big 12", colors:["Red","Navy"], alums:["Rob Gronkowski","Tedy Bruschi"] },
  "Arizona State":       { conference:"Big 12", colors:["Maroon","Gold"], alums:["Terrell Suggs","Mike Haynes","Pat Tillman"] },
  "Arkansas":            { conference:"SEC", colors:["Red","White"], alums:["Darren McFadden","Felix Jones"] },
  "Arkansas-Pine Bluff": { conference:"SWAC", colors:["Black","Gold"], alums:["Darius Philon"] },
  "Auburn":              { conference:"SEC", colors:["Orange","Navy"], alums:["Bo Jackson","Cam Newton","Kevin Greene"] },
  "BYU":                 { conference:"Big 12", colors:["Blue","White"], alums:["Steve Young","Marc Wilson","Todd Christensen"] },
  "Baylor":              { conference:"Big 12", colors:["Green","Gold"], alums:["Robert Griffin III","Corey Coleman"] },
  "Bethune-Cookman":     { conference:"SWAC", colors:["Maroon","Gold"], alums:["Rashean Mathis","Lavelle Hawkins"] },
  "Boise State":         { conference:"Pac-12", colors:["Blue","Orange"], alums:["Quinton Spain"] },
  "Boston College":      { conference:"ACC", colors:["Maroon","Gold"], alums:["Doug Flutie","Matt Ryan","Luke Kuechly"] },
  "Buffalo":             { conference:"MAC", colors:["Blue","White"], alums:["Khalil Mack","Lee Smith"] },
  "California":          { conference:"ACC", colors:["Blue","Gold"], alums:["Aaron Rodgers","Marshawn Lynch"] },
  "Central Florida":     { conference:"Big 12", colors:["Black","Gold"], alums:["Daunte Culpepper","Brandon Marshall"] },
  "Central Michigan":    { conference:"MAC", colors:["Maroon","Gold"], alums:["Eric Fisher","Joe Staley"] },
  "Chadron State":       { conference:"RMAC (D2)", colors:["Red","Blue"], alums:[] },
  "Charlotte":           { conference:"American Athletic", colors:["Green","White"], alums:["Markus Wheaton"] },
  "Cincinnati":          { conference:"Big 12", colors:["Red","Black"], alums:["Mick Tingelhoff","Ickey Woods"] },
  "Clemson":             { conference:"ACC", colors:["Orange","Purple"], alums:["Trevor Lawrence","DeAndre Hopkins","Sammy Watkins"] },
  "Coastal Carolina":    { conference:"Sun Belt", colors:["Teal","Bronze"], alums:["Jaycee Horn"] },
  "Colorado State":      { conference:"Pac-12", colors:["Green","Gold"], alums:["Clark Haggans","Isaiah Oliver"] },
  "Connecticut":         { conference:"Independent", colors:["Navy","White"], alums:["Donald Brown"] },
  "Delaware":            { conference:"Conference USA", colors:["Blue","Gold"], alums:["Joe Flacco","Rich Gannon"] },
  "Duke":                { conference:"ACC", colors:["Blue","White"], alums:["Ben Bennett","Conner Vernon"] },
  "East Carolina":       { conference:"American Athletic", colors:["Purple","Gold"], alums:["Chris Johnson","Mario Williams"] },
  "Eastern Illinois":    { conference:"OVC", colors:["Blue","Gray"], alums:["Tony Romo","Jimmy Garoppolo"] },
  "Eastern Michigan":    { conference:"MAC", colors:["Green","White"], alums:["Charlie Batch"] },
  "Eastern Washington":  { conference:"Big Sky", colors:["Red","White"], alums:["Cooper Kupp","Kendrick Bourne"] },
  "FIU":                 { conference:"Conference USA", colors:["Navy","Gold"], alums:["T.Y. Hilton","Jonathan Cyprien"] },
  "Florida":             { conference:"SEC", colors:["Orange","Blue"], alums:["Emmitt Smith","Jevon Kearse","Reggie Nelson"] },
  "Florida Atlantic":    { conference:"American Athletic", colors:["Red","Blue"], alums:["Daniel Thomas"] },
  "Florida International":{ conference:"Conference USA", colors:["Navy","Gold"], alums:["T.Y. Hilton","Jonathan Cyprien"] },
  "Florida State":       { conference:"ACC", colors:["Maroon","Gold"], alums:["Deion Sanders","Warrick Dunn","Derrick Brooks"] },
  "Fresno State":        { conference:"Pac-12", colors:["Red","Blue"], alums:["David Carr","Derek Carr","Kevin Dyson"] },
  "Garden City CC":      { conference:"NJCAA", colors:["Blue","Gold"], alums:[] },
  "Georgia":             { conference:"SEC", colors:["Red","Black"], alums:["Herschel Walker","Matthew Stafford","A.J. Green"] },
  "Georgia Tech":        { conference:"ACC", colors:["Gold","White"], alums:["Demaryius Thomas","Calvin Johnson"] },
  "Harvard":             { conference:"Ivy League", colors:["Red","White"], alums:["Ryan Fitzpatrick","Matt Birk"] },
  "Hofstra":             { conference:"CAA (football discontinued)", colors:["Gold","Blue"], alums:["Wayne Chrebet"] },
  "Houston":             { conference:"Big 12", colors:["Red","White"], alums:["Andre Ware","Kevin Kolb"] },
  "Hutchinson CC":       { conference:"NJCAA", colors:["Blue","Orange"], alums:["Garrison Hearst"] },
  "Idaho":               { conference:"Big Sky", colors:["Gold","Silver"], alums:["Brian Westbrook","John Friesz"] },
  "Illinois":            { conference:"Big Ten", colors:["Orange","Blue"], alums:["Dick Butkus","Jeff George"] },
  "Iowa":                { conference:"Big Ten", colors:["Black","Gold"], alums:["Bob Sanders","Dallas Clark"] },
  "Iowa State":          { conference:"Big 12", colors:["Red","Gold"], alums:["Seneca Wallace","David Montgomery"] },
  "Jackson State":       { conference:"SWAC", colors:["Blue","White"], alums:["Walter Payton","Lem Barney","Jackie Slater"] },
  "Kansas":              { conference:"Big 12", colors:["Red","Blue"], alums:["Gale Sayers","John Riggins"] },
  "Kansas State":        { conference:"Big 12", colors:["Purple","White"], alums:["Darren Sproles","Jordy Nelson"] },
  "Kent State":          { conference:"MAC", colors:["Blue","Gold"], alums:["Julian Edelman","Josh Cribbs"] },
  "Kentucky":            { conference:"SEC", colors:["Blue","White"], alums:["Tim Couch","Randall Cobb"] },
  "LSU":                 { conference:"SEC", colors:["Purple","Gold"], alums:["Patrick Peterson","Odell Beckham Jr."] },
  "Louisiana":           { conference:"Sun Belt", colors:["Red","White"], alums:["Phillip Tanner"] },
  "Louisville":          { conference:"ACC", colors:["Red","Black"], alums:["Johnny Unitas","Lamar Jackson"] },
  "Marshall":            { conference:"Sun Belt", colors:["Green","White"], alums:["Randy Moss","Chad Pennington","Byron Leftwich"] },
  "Maryland":            { conference:"Big Ten", colors:["Red","Gold","Black"], alums:["Stefon Diggs","D.J. Moore","Vernon Davis"] },
  "Massachusetts":       { conference:"MAC", colors:["Maroon","White"], alums:["Victor Cruz"] },
  "Memphis":             { conference:"American Athletic", colors:["Blue","Gray"], alums:["DeAngelo Williams","Isaac Bruce"] },
  "Miami (FL)":          { conference:"ACC", colors:["Orange","Green","White"], alums:["Warren Sapp","Ray Lewis","Ed Reed"] },
  "Miami (OH)":          { conference:"MAC", colors:["Red","White"], alums:["Ben Roethlisberger","Travis Prentice"] },
  "Michigan":            { conference:"Big Ten", colors:["Yellow","Blue"], alums:["Charles Woodson","Tom Brady","Desmond Howard"] },
  "Michigan State":      { conference:"Big Ten", colors:["Green","White"], alums:["Plaxico Burress","Carl Banks"] },
  "Middle Tennessee State":{ conference:"Conference USA", colors:["Blue","White"], alums:["Boo Mitchell"] },
  "Minnesota":           { conference:"Big Ten", colors:["Maroon","Gold"], alums:["Matt Birk","Marion Barber"] },
  "Minnesota State-Mankato":{ conference:"NSIC (D2)", colors:["Purple","Gold"], alums:["Adam Thielen"] },
  "Mississippi State":   { conference:"SEC", colors:["Maroon","White"], alums:["Dak Prescott","Fletcher Cox"] },
  "Mississippi Valley State":{ conference:"SWAC", colors:["Green","White"], alums:["Jerry Rice"] },
  "Missouri":            { conference:"SEC", colors:["Black","Gold"], alums:["Blaine Gabbert"] },
  "NC State":            { conference:"ACC", colors:["Red","White"], alums:["Philip Rivers","Torry Holt"] },
  "Nebraska":            { conference:"Big Ten", colors:["Red","White"], alums:["Mike Rozier","Ahman Green"] },
  "Nevada":              { conference:"Mountain West", colors:["Navy","Silver"], alums:["Colin Kaepernick"] },
  "New Mexico":          { conference:"Mountain West", colors:["Red","Silver"], alums:["Bobby Anderson"] },
  "North Carolina":      { conference:"ACC", colors:["Light Blue","White"], alums:["Lawrence Taylor","Julius Peppers","Hakeem Nicks"] },
  "North Dakota State":  { conference:"Mountain West", colors:["Green","Yellow"], alums:["Carson Wentz","Trey Lance"] },
  "Northern Colorado":   { conference:"Big Sky", colors:["Blue","Gold"], alums:["Austin Ekeler","Vincent Jackson"] },
  "Northern Illinois":   { conference:"Mountain West", colors:["Red","Black"], alums:["Lerentee McCray"] },
  "Northwest Mississippi CC":{ conference:"NJCAA", colors:["Navy","Gold"], alums:[] },
  "Notre Dame":          { conference:"Independent", colors:["Gold","Blue"], alums:["Joe Montana","Jerome Bettis","Tim Brown"] },
  "Ohio State":          { conference:"Big Ten", colors:["Red","Gray"], alums:["Ezekiel Elliott","Joey Bosa","Cris Carter"] },
  "Oklahoma":            { conference:"SEC", colors:["Red","White"], alums:["Adrian Peterson","Sam Bradford"] },
  "Oklahoma State":      { conference:"Big 12", colors:["Orange","Black"], alums:["Barry Sanders","Thurman Thomas","Dez Bryant"] },
  "Ole Miss":            { conference:"SEC", colors:["Red","Navy"], alums:["Archie Manning","Patrick Willis"] },
  "Oregon":              { conference:"Big Ten", colors:["Green","Yellow"], alums:["Marcus Mariota","LaMichael James"] },
  "Oregon State":        { conference:"Pac-12", colors:["Orange","Black"], alums:["Steven Jackson","Brandin Cooks"] },
  "Penn State":          { conference:"Big Ten", colors:["Navy","White"], alums:["Franco Harris","Saquon Barkley","Jack Ham"] },
  "Pittsburgh":          { conference:"ACC", colors:["Blue","Gold"], alums:["Dan Marino","Tony Dorsett","Larry Fitzgerald"] },
  "Portland State":      { conference:"Big Sky", colors:["Green","White"], alums:["Neil Lomax","Jerry Rice (no)"] },
  "Purdue":              { conference:"Big Ten", colors:["Black","Gold"], alums:["Drew Brees","Bob Griese","Len Dawson"] },
  "Rutgers":             { conference:"Big Ten", colors:["Red","White"], alums:["Mohamed Sanu","Kenny Britt"] },
  "SMU":                 { conference:"ACC", colors:["Red","Blue"], alums:["Eric Dickerson","Craig James"] },
  "Santa Monica CC":     { conference:"CCCAA", colors:["Blue","White"], alums:[] },
  "Savannah State":      { conference:"SIAC (D2)", colors:["Orange","Blue"], alums:["Lorenzo Booker"] },
  "South Alabama":       { conference:"Sun Belt", colors:["Red","Blue","White"], alums:["Terrence Magee"] },
  "South Carolina":      { conference:"SEC", colors:["Maroon","Black"], alums:["Stephon Gilmore","Jadeveon Clowney","Marcus Lattimore"] },
  "South Dakota State":  { conference:"Missouri Valley", colors:["Yellow","Blue"], alums:["Adam Vinatieri","Dallas Goedert"] },
  "South Florida":       { conference:"American Athletic", colors:["Green","Gold"], alums:["Carlton Hadden"] },
  "Southern Miss":       { conference:"Sun Belt", colors:["Black","Gold"], alums:["Brett Favre","Ray Guy"] },
  "Stanford":            { conference:"ACC", colors:["Red","White"], alums:["John Elway","Andrew Luck","Christian McCaffrey"] },
  "Syracuse":            { conference:"ACC", colors:["Orange","Blue"], alums:["Jim Brown","Marvin Harrison","Floyd Little"] },
  "TCU":                 { conference:"Big 12", colors:["Purple","White"], alums:["LaDainian Tomlinson","Sammy Baugh"] },
  "Temple":              { conference:"American Athletic", colors:["Red","White"], alums:["Paul Palmer"] },
  "Tennessee":           { conference:"SEC", colors:["Orange","White"], alums:["Peyton Manning","Reggie White","Alvin Kamara"] },
  "Tennessee-Chattanooga":{ conference:"Southern Conference", colors:["Navy","Gold"], alums:["Terrell Davis","Ray Brown"] },
  "Texas":               { conference:"SEC", colors:["Orange","White"], alums:["Vince Young","Earl Campbell","Ricky Williams"] },
  "Texas A&M":           { conference:"SEC", colors:["Maroon","White"], alums:["Von Miller","Mike Evans","Dat Nguyen"] },
  "Texas Southern":      { conference:"SWAC", colors:["Maroon","Gray"], alums:["Michael Strahan","Johnnie Morton"] },
  "Texas Tech":          { conference:"Big 12", colors:["Red","Black"], alums:["Michael Crabtree","Wes Welker","Zach Thomas"] },
  "Toledo":              { conference:"MAC", colors:["Navy","Gold"], alums:["Kareem Hunt"] },
  "Troy":                { conference:"Sun Belt", colors:["Red","Silver"], alums:["DeMarcus Ware","Emmanuel Ogbah"] },
  "Tulane":              { conference:"American Athletic", colors:["Green","Light Blue"], alums:["Shaun King","Patrick Ramsey"] },
  "UCF":                 { conference:"Big 12", colors:["Black","Gold"], alums:["Daunte Culpepper","Brandon Marshall"] },
  "UCLA":                { conference:"Big Ten", colors:["Blue","Gold"], alums:["Troy Aikman","Jonathan Ogden","Keenan Allen"] },
  "UNLV":                { conference:"Mountain West", colors:["Red","Gray"], alums:["Nolan Harrison"] },
  "USC":                 { conference:"Big Ten", colors:["Red","Gold"], alums:["Marcus Allen","Reggie Bush"] },
  "UTEP":                { conference:"Mountain West", colors:["Orange","Blue","White"], alums:["Don Maynard"] },
  "UTSA":                { conference:"American Athletic", colors:["Orange","Blue","White"], alums:[] },
  "Utah":                { conference:"Big 12", colors:["Red","White"], alums:["Alex Smith","Steve Smith Sr."] },
  "Utah State":          { conference:"Pac-12", colors:["Navy","White"], alums:["Jordan Love"] },
  "VCU":                 { conference:"Atlantic 10 (no football)", colors:["Black","Gold"], alums:[] },
  "Virginia":            { conference:"ACC", colors:["Navy","Orange"], alums:["Chris Long","Thomas Jones"] },
  "Virginia Tech":       { conference:"ACC", colors:["Maroon","Orange"], alums:["Michael Vick","Bruce Smith","DeAngelo Hall"] },
  "Wake Forest":         { conference:"ACC", colors:["Gold","Black"], alums:["Brian Piccolo","Bill George"] },
  "Washington":          { conference:"Big Ten", colors:["Purple","Gold"], alums:["Warren Moon","Marcus Peters"] },
  "Washington State":    { conference:"Pac-12", colors:["Red","Gray"], alums:["Drew Bledsoe","Gardner Minshew"] },
  "West Alabama":        { conference:"Gulf South (D2)", colors:["Blue","Gold"], alums:[] },
  "West Virginia":       { conference:"Big 12", colors:["Gold","Blue"], alums:["Pat White","Tavon Austin"] },
  "Western Colorado":    { conference:"RMAC (D2)", colors:["Maroon","Gold"], alums:["Austin Ekeler"] },
  "Western Kentucky":    { conference:"Conference USA", colors:["Red","White"], alums:["Willie Taggart"] },
  "Western Michigan":    { conference:"MAC", colors:["Brown","Gold"], alums:["Greg Jennings"] },
  "Wisconsin":           { conference:"Big Ten", colors:["Red","White"], alums:["Ron Dayne","J.J. Watt","Montee Ball"] },
  "Wyoming":             { conference:"Mountain West", colors:["Brown","Gold"], alums:["Trevor Reilly"] },
  "Yale":                { conference:"Ivy League", colors:["Blue","White"], alums:["Gary Fencik","Rich Diana"] },
};

export default function NFLCollegeTrivia() {
  const [phase, setPhase] = useState("idle");
  const [player, setPlayer] = useState(null);
  const [answer, setAnswer] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [history, setHistory] = useState([]);
  const [queue, setQueue] = useState([]);
  const [shake, setShake] = useState(false);
  const [showGiveUp, setShowGiveUp] = useState(false);
  const [milestone, setMilestone] = useState(null);
  const [hintAvailable, setHintAvailable] = useState(true);
  const [hintText, setHintText] = useState(null);
  const [hintUsedThisStreak, setHintUsedThisStreak] = useState(false);
  const [confirmHint, setConfirmHint] = useState(false);

  const MILESTONES = {
    5:  { emoji: "📈", msg: "Good Start" },
    10: { emoji: "🧠", msg: "Looks like we've got a ball knower on our hands." },
    15: { emoji: "🧃", msg: "Someone has juice." },
    20: { emoji: "🧐", msg: "You better not be looking these up." },
    25: { emoji: "🧱", msg: "Alright you're built different." },
    30: { emoji: "😱", msg: "Mel Kiper Jr. is that you?" },
    40: { emoji: "🤜", msg: "Everything else can wait. Keep going." },
    50: { emoji: "🐐", msg: "Ok goat." },
  };
  const trackPlay = usePlayCount("nfl-college-trivia");
  const inputRef = useRef(null);

  useEffect(() => { nextPlayer(shuffle(PLAYERS)); }, []);   // skip the start screen



  function nextPlayer(q) {
    const nq = q.length > 0 ? q : shuffle(PLAYERS);
    setPlayer(nq[0]); setQueue(nq.slice(1));
    setAnswer(""); setAttempts(0); setShake(false); setPhase("playing"); setHintText(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 80);
  }

  function handleSubmit(e, picked) {
    if (e && e.preventDefault) e.preventDefault();
    const guess = (picked ?? answer).trim();
    if (!guess || phase !== "playing") return;
    trackPlay();
    window.scrollTo({ top: 0, behavior: "smooth" });   // back up to the player as soon as a guess is in
    const correct = checkAnswer(guess, player.colleges);
    if (correct || attempts + 1 >= 3) inputRef.current?.blur();   // done with this player: drop the keyboard
    if (correct) {
      const ns = streak + 1; setStreak(ns); if (!hintUsedThisStreak) setHintAvailable(true);
      if (ns > bestStreak) setBestStreak(ns);
      setHistory(h => [...h, { name: player.name, colleges: player.colleges, correct: true }]);
      setPhase("correct");
      if (MILESTONES[ns]) {
        setMilestone(MILESTONES[ns]);
        setTimeout(() => setMilestone(null), 3000);
      }
      setTimeout(() => nextPlayer(queue), 2000);
    } else {
      const na = attempts + 1; setShake(true); setTimeout(() => setShake(false), 500);
      if (na >= 3) {
        setStreak(0); setHintAvailable(true); setHintUsedThisStreak(false);
        setHistory(h => [...h, { name: player.name, colleges: player.colleges, correct: false }]);
        setAttempts(na); setPhase("reveal");
        setTimeout(() => nextPlayer(queue), 3000);
      } else {
        setAttempts(na); setAnswer(""); inputRef.current?.focus({ preventScroll: true });
      }
    }
  }

  function handleHint() {
    if (!hintAvailable || !player || phase !== "playing") return;
    const college = player.colleges[0];
    const info = SCHOOL_HINTS[college];

    // Two kinds of hint: the school's current conference, or another notable NFL player from there.
    const options = [];
    if (info?.conference) options.push(`Current conference: ${info.conference}`);
    const alums = [...new Set([...(info?.alums || []), ...(ALUMS_BY_SCHOOL[college] || [])])]
      .filter(a => a !== player.name);
    if (alums.length > 0) options.push(`Notable NFL alum: ${alums[Math.floor(Math.random() * alums.length)]}`);
    setHintText(options.length ? options[Math.floor(Math.random() * options.length)]
                               : "Small school: no other notable NFL alums on our list");

    setHintAvailable(false);
    setHintUsedThisStreak(true);
    inputRef.current?.focus();
  }

  const suggestions = phase === "playing" ? suggestSchools(answer) : [];
  // The list opens below the box; on a phone the keyboard would cover it, so lift the box up the screen.
  function keepListVisible() {
    requestAnimationFrame(() => {
      const el = inputRef.current; if (!el) return;
      const r = el.getBoundingClientRect();
      const visible = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      if (r.bottom + 290 > visible) window.scrollBy({ top: r.top - 70, behavior: "smooth" });
    });
  }
  const posColor = player ? (POS_COLORS[player.position] || "#888") : "#888";
  const borderColor = phase === "correct" ? "#2ecc71" : phase === "reveal" ? "#e74c3c" : "#181830";

  return (
    <div style={{
      minHeight:"100vh", background:"#07070f",
      backgroundImage:"radial-gradient(ellipse at 50% 0%,#10102a 0%,#07070f 60%)",
      color:"#f0f0f0", fontFamily:"'Oswald',sans-serif",
      display:"flex", flexDirection:"column", alignItems:"center",
      padding:"84px 16px 56px",
    }}>
      <Helmet>
  <title>NFL College Trivia – TrivialSports</title>
  <meta name="description" content="Guess which college each NFL player attended. Test your knowledge of football's pipeline from campus to the pros." />
  <meta property="og:title" content="NFL College Trivia – TrivialSports" />
  <meta property="og:description" content="Guess which college each NFL player attended. Test your knowledge of football's pipeline from campus to the pros." />
  <meta property="og:url" content="https://trivialsports.com/games/nfl-college-trivia" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="https://trivialsports.com/trivspo_banner.png" />
</Helmet>
      <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <style>{`
        @keyframes shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-5px)}80%{transform:translateX(5px)}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.7}}
        @keyframes milestoneIn{from{opacity:0;transform:scale(.7)}to{opacity:1;transform:scale(1)}}
        .fadein{animation:fadeUp .35s cubic-bezier(.22,1,.36,1) both}
      `}</style>

      <div style={{textAlign:"center",marginBottom:24}}>
        <div style={{fontSize:9,letterSpacing:7,color:"#ffffff22",textTransform:"uppercase",marginBottom:8}}>NFL Alma Maters</div>
        <h1 style={{
          fontSize:"clamp(28px,6vw,50px)",fontWeight:900,margin:0,lineHeight:1,
          background:"linear-gradient(135deg,#8a6020,#e8c85a,#c8971e,#e8c85a,#8a6020)",
          WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",letterSpacing:-1,
        }}>{"Where'd He Play?"}</h1>
        <p style={{color:"#ffffff33",fontSize:10,margin:"8px 0 0",letterSpacing:3,textTransform:"uppercase"}}>
          Name the college &middot; 3 tries &middot; keep your streak
        </p>
      </div>

      <div style={{
        display:"flex",marginBottom:24,background:"#0b0b1e",
        border:"1px solid #161632",borderRadius:12,overflow:"hidden",
      }}>
        <>
          <div style={{padding:"13px 36px",textAlign:"center",borderRight:"1px solid #161632"}}>
            <div style={{fontSize:26,fontWeight:900,color:streak>=5?"#e74c3c":"#c8a050",lineHeight:1}}>{streak}</div>
            <div style={{fontSize:8,color:"#ffffff33",letterSpacing:4,textTransform:"uppercase",marginTop:3}}>Streak{streak>=1?" 🔥":""}</div>
          </div>
          <div style={{padding:"13px 36px",textAlign:"center"}}>
            <div style={{fontSize:26,fontWeight:900,color:"#c8a050",lineHeight:1}}>{bestStreak}</div>
            <div style={{fontSize:8,color:"#ffffff33",letterSpacing:4,textTransform:"uppercase",marginTop:3}}>Best</div>
          </div>
        </>
      </div>

      <div className="fadein" key={player?.name||"idle"} style={{
        width:"100%",maxWidth:420,
        background:"linear-gradient(165deg,#0e0e22,#080816)",
        border:`2px solid ${borderColor}`,
        borderRadius:22,padding:"30px 26px 26px",
        boxShadow:"0 16px 60px #00000099",
        display:"flex",flexDirection:"column",alignItems:"center",
        transition:"border-color .4s, box-shadow .4s",
      }}>

        {phase==="idle" && (
          <div style={{textAlign:"center",padding:"8px 0"}}>
            <div style={{fontSize:52,marginBottom:16}}>{"🏈"}</div>
            <p style={{color:"#a0a0c0",fontSize:13,lineHeight:1.9,marginBottom:24,maxWidth:280}}>
              A player appears. Guess what college they attended. 3 tries per player.
            </p>
            <button onClick={()=>nextPlayer(queue)} style={{
              background:"linear-gradient(135deg,#8a6020,#c8971e,#e8c85a)",
              color:"#07070f",border:"none",borderRadius:10,
              padding:"13px 38px",fontSize:14,fontWeight:900,
              cursor:"pointer",letterSpacing:1.5,textTransform:"uppercase",
            }}>Start Game</button>
          </div>
        )}
        {(phase==="playing"||phase==="correct"||phase==="reveal") && player && (
          <div style={{width:"100%",textAlign:"center"}}>

            <h2 style={{
              fontSize:"clamp(20px,5vw,30px)",fontWeight:900,margin:"0 0 4px",lineHeight:1.2,
              color:phase==="correct"?"#2ecc71":phase==="reveal"?"#e74c3c":"#eeeeee",
              transition:"color .3s",letterSpacing:-0.5,textAlign:"center",
            }}>{player.name}</h2>

            <div style={{
              display:"inline-flex",alignItems:"center",gap:6,
              background:posColor+"18",border:`1px solid ${posColor}44`,
              borderRadius:100,padding:"3px 12px",margin:"0 0 4px",
            }}>
              <span style={{color:posColor,fontSize:10,fontWeight:800,letterSpacing:1}}>{player.position}</span>
            </div>

            <div style={{fontSize:10,color:"#c8a050",margin:"4px 0 16px",lineHeight:1.9}}>
              {player.teams.join(" \u00B7 ")}
            </div>

            <div style={{display:"flex",gap:8,justifyContent:"center",marginBottom:18}}>
              {[0,1,2].map(i=>(
                <div key={i} style={{
                  width:10,height:10,borderRadius:"50%",
                  background:phase==="reveal"?"#e74c3c":i<attempts?"#e74c3c":i===attempts&&phase==="playing"?posColor:"transparent",
                  border:`2px solid ${phase==="reveal"?"#e74c3c77":i<attempts?"#e74c3c77":i===attempts&&phase==="playing"?posColor:"#1e1e3c"}`,
                  boxShadow:i===attempts&&phase==="playing"?`0 0 8px ${posColor}88`:"none",
                  transition:"all .3s",
                }}/>
              ))}
            </div>

            {(phase==="correct"||phase==="reveal") && (
              <div style={{
                marginBottom:14,padding:"12px 18px",
                background:"#080818",borderRadius:10,
                border:`1px solid ${phase==="correct"?"#2ecc7130":"#e74c3c30"}`,
              }}>
                <div style={{fontSize:10,color:"#ffffff44",marginBottom:3,letterSpacing:1.5,textTransform:"uppercase"}}>
                  {phase==="correct"?"Correct!":"Answer"}
                </div>
                <div style={{fontSize:20,fontWeight:900,color:phase==="correct"?"#2ecc71":"#e74c3c"}}>
                  {player.colleges.join(" / ")}
                </div>
                <div style={{fontSize:9,color:"#ffffff33",marginTop:5,letterSpacing:2,textTransform:"uppercase"}}>Next player incoming</div>
              </div>
            )}
            {phase==="playing" && hintText && (
              <div style={{
                marginBottom:10,padding:"8px 14px",
                background:"#c8a05015",border:"1px solid #c8a05044",
                borderRadius:8,fontSize:13,color:"#c8a050",
                letterSpacing:0.5,fontStyle:"italic",
              }}>💡 {hintText}</div>
            )}
            {phase==="playing" && (
              <div style={{position:"relative"}}>
              <div style={{display:"flex",gap:8,animation:shake?"shake .5s ease":"none"}}>
                <input ref={inputRef} value={answer} onChange={e=>{ setAnswer(e.target.value); keepListVisible(); }}
                  onKeyDown={e=>{ if(e.key==="Enter") handleSubmit(e); }}
                  placeholder="Type the college..."
                  style={{
                    flex:1,background:"#07071a",border:"2px solid #141432",
                    borderRadius:10,padding:"12px 14px",fontSize:16,
                    color:"#f0f0f0",outline:"none",fontFamily:"'Oswald',sans-serif",
                    transition:"border-color .2s",
                  }}
                  onFocus={e=>e.target.style.borderColor=posColor}
                  onBlur={e=>e.target.style.borderColor="#141432"}
                  autoComplete="off"
                />
                <button onClick={handleSubmit} style={{
                  background:posColor,color:"#07070f",border:"none",
                  borderRadius:10,padding:"12px 20px",fontSize:17,fontWeight:900,
                  cursor:"pointer",boxShadow:`0 4px 14px ${posColor}55`,
                }}>{"→"}</button>
              </div>
              {suggestions.length > 0 && (
                <div style={{
                  position:"absolute",left:0,right:0,top:"100%",marginTop:6,zIndex:50,
                  background:"#0e0e22",border:`1px solid ${posColor}55`,borderRadius:10,
                  overflow:"hidden",boxShadow:"0 12px 32px #000000aa",textAlign:"left",
                }}>
                  {suggestions.map(sc => (
                    <button key={sc}
                      onPointerDown={e => e.preventDefault()}
                      onClick={() => { setAnswer(sc); handleSubmit(null, sc); }}
                      style={{
                        display:"block",width:"100%",background:"transparent",border:"none",
                        borderBottom:"1px solid #ffffff0d",color:"#e8e8f0",textAlign:"left",
                        padding:"12px 14px",fontSize:16,fontFamily:"'Oswald',sans-serif",cursor:"pointer",
                      }}>{sc}</button>
                  ))}
                </div>
              )}
              </div>
            )}
            {suggestions.length > 0 && <div style={{height:320}}/>}

            {phase==="playing" && (
              <div style={{display:"flex",gap:8,marginTop:10}}>
                <button
                  onClick={() => { if (hintAvailable) setConfirmHint(true); }}
                  disabled={!hintAvailable}
                  title={hintAvailable ? "Use your hint" : "Earn a hint by getting the next one right"}
                  style={{
                    flex:1,background:"transparent",
                    color:hintAvailable?"#c8a050":"#ffffff22",
                    border:`1px solid ${hintAvailable?"#c8a05055":"#ffffff11"}`,
                    borderRadius:10,padding:"8px 0",fontSize:11,fontWeight:700,
                    cursor:hintAvailable?"pointer":"default",
                    letterSpacing:1.5,textTransform:"uppercase",
                    transition:"color .2s, border-color .2s, background .2s",
                  }}
                  onMouseEnter={e=>{if(hintAvailable){e.currentTarget.style.background="#c8a05015";e.currentTarget.style.borderColor="#c8a05099";}}}
                  onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.borderColor=hintAvailable?"#c8a05055":"#ffffff11";}}
                >💡 Hint {hintAvailable ? "●" : "○"}</button>
                <button onClick={()=>setShowGiveUp(true)} style={{
                  flex:1,background:"transparent",
                  color:"#ffffff55",border:"1px solid #ffffff22",borderRadius:10,
                  padding:"8px 0",fontSize:11,fontWeight:700,cursor:"pointer",
                  letterSpacing:1.5,textTransform:"uppercase",transition:"color .2s, border-color .2s",
                }}
                  onMouseEnter={e=>{e.target.style.color="#e74c3c";e.target.style.borderColor="#e74c3c44";}}
                  onMouseLeave={e=>{e.target.style.color="#ffffff55";e.target.style.borderColor="#ffffff22";}}
                >No Idea</button>
              </div>
            )}

          </div>
        )}
      </div>

      {confirmHint && (
        <div onClick={() => setConfirmHint(false)} style={{
          position:"fixed",inset:0,background:"#000000aa",display:"flex",alignItems:"center",
          justifyContent:"center",zIndex:1000,padding:24,
        }}>
          <div onClick={e => e.stopPropagation()} style={{
            background:"#12122a",border:"1px solid #c8a05055",borderRadius:14,padding:"22px 20px",
            maxWidth:320,width:"100%",textAlign:"center",boxShadow:"0 20px 50px #000000cc",
          }}>
            <div style={{fontSize:26,marginBottom:6}}>💡</div>
            <div style={{fontFamily:"'Oswald',sans-serif",fontSize:20,color:"#e8e8f0",marginBottom:8}}>Use your hint?</div>
            <div style={{fontSize:14,color:"#ffffff99",lineHeight:1.5,marginBottom:18}}>
              You only get one hint per streak. You won't get another until this streak ends.
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={() => setConfirmHint(false)} style={{
                flex:1,background:"transparent",color:"#ffffff88",border:"1px solid #ffffff22",
                borderRadius:10,padding:"11px 0",fontSize:14,fontWeight:700,cursor:"pointer",
              }}>Cancel</button>
              <button onClick={() => { setConfirmHint(false); handleHint(); }} style={{
                flex:1,background:"#c8a050",color:"#12122a",border:"none",
                borderRadius:10,padding:"11px 0",fontSize:14,fontWeight:700,cursor:"pointer",
              }}>Use hint</button>
            </div>
          </div>
        </div>
      )}

      {milestone && (
        <div style={{
          position:"fixed",inset:0,display:"flex",alignItems:"center",
          justifyContent:"center",zIndex:999,pointerEvents:"none",
        }}>
          <div style={{
            background:"linear-gradient(135deg,#1a1a3e,#0f0f2a)",
            border:"2px solid #c8a05055",
            borderRadius:20,padding:"32px 40px",textAlign:"center",
            boxShadow:"0 0 60px #c8a05033,0 20px 60px #00000088",
            animation:"milestoneIn .35s cubic-bezier(.34,1.56,.64,1)",
            maxWidth:320,
          }}>
            <div style={{fontSize:52,lineHeight:1,marginBottom:12}}>{milestone.emoji}</div>
            <div style={{
              fontSize:13,fontWeight:900,color:"#c8a050",letterSpacing:3,
              textTransform:"uppercase",marginBottom:8,
            }}>
              {Object.keys(MILESTONES).find(k => MILESTONES[k] === milestone)} streak
            </div>
            <div style={{fontSize:17,color:"#e8e8f0",fontFamily:"'Oswald',sans-serif",lineHeight:1.5}}>
              {milestone.msg}
            </div>
          </div>
        </div>
      )}

      {showGiveUp && (
        <div style={{
          position:"fixed",inset:0,background:"#000000bb",
          display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,
        }}>
          <div style={{
            background:"#0e0e22",border:"2px solid #e74c3c55",borderRadius:18,
            padding:"32px 28px",maxWidth:320,width:"90%",textAlign:"center",
            boxShadow:"0 24px 80px #000000cc",
          }}>
            <h3 style={{margin:"0 0 10px",fontSize:18,fontWeight:900,color:"#eeeeee"}}>Give up?</h3>
            <p style={{margin:"0 0 24px",fontSize:13,color:"#a0a0c0",lineHeight:1.7}}>
              Your current streak of <span style={{color:"#e74c3c",fontWeight:900}}>{streak}</span> will end.
            </p>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setShowGiveUp(false)} style={{
                flex:1,background:"#141432",color:"#c8a050",border:"1px solid #c8a05044",
                borderRadius:10,padding:"11px 0",fontSize:13,fontWeight:700,cursor:"pointer",
              }}>Cancel</button>
              <button onClick={()=>{
                setShowGiveUp(false);
                setStreak(0);
                setHintAvailable(true);
                setHintUsedThisStreak(false);
                setHistory(h=>[...h,{name:player.name,colleges:player.colleges,correct:false}]);
                setAttempts(3);
                setPhase("reveal");
                setTimeout(()=>nextPlayer(queue),3000);
              }} style={{
                flex:1,background:"#e74c3c",color:"#fff",border:"none",
                borderRadius:10,padding:"11px 0",fontSize:13,fontWeight:900,cursor:"pointer",
                boxShadow:"0 4px 14px #e74c3c44",
              }}>No Idea</button>
            </div>
          </div>
        </div>
      )}
      {history.length>0&&(
        <div style={{width:"100%",maxWidth:420,marginTop:20}}>
          <div style={{fontSize:8,letterSpacing:6,color:"#ffffff22",textTransform:"uppercase",marginBottom:8}}>Recent</div>
          {[...history].reverse().slice(0,8).map((h,i)=>(
            <div key={i} style={{
              display:"flex",justifyContent:"space-between",alignItems:"center",
              padding:"8px 13px",marginBottom:4,background:"#09091c",
              border:`1px solid ${h.correct?"#2ecc7115":"#e74c3c15"}`,
              borderRadius:9,fontSize:12,
            }}>
              <span style={{color:"#c8a050",fontWeight:700}}>{h.name}</span>
              <span style={{color:"#ffffff44",fontSize:10}}>{h.colleges.join(" / ")}</span>
              <span style={{color:h.correct?"#2ecc71":"#e74c3c",fontSize:16}}>{h.correct?"✓":"✗"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
