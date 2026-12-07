import { useState, useEffect, useRef, useCallback } from "react";
import { Helmet } from "react-helmet-async";

const G = {
  WIDTH: 800,
  HEIGHT: 450,
  GROUND_Y: 390,
  GRAVITY: 0.4,
  BALL_RADIUS: 14,
  SLIME_RADIUS: 45,
  JUMP_FORCE: -9.5,
  SLIME_SPEED: 4.8,
  BALL_BOUNCE: 0.7,
  BALL_SLIME_BOUNCE: 1.05,
  MAX_BALL_SPEED: 14,
  WINNING_SCORE: 7,
  GOAL_WIDTH: 50,
  GOAL_HEIGHT: 90,
  GOAL_POST_W: 6,
};

const COUNTRIES = [
  { name: "Afghanistan", flag: "🇦🇫", primary: "#f80808", highlight: "#fa6a6a" },
  { name: "Albania", flag: "🇦🇱", primary: "#cc0000", highlight: "#e06060" },
  { name: "Algeria", flag: "🇩🇿", primary: "#d4c9a8", highlight: "#f5f0e0" },
  { name: "American Samoa", flag: "🇦🇸", primary: "#080878", highlight: "#6a6aae" },
  { name: "Andorra", flag: "🇦🇩", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Angola", flag: "🇦🇴", primary: "#d82818", highlight: "#e77e74" },
  { name: "Anguilla", flag: "🇦🇮", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Antigua and Barbuda", flag: "🇦🇬", primary: "#c80818", highlight: "#de6a74" },
  { name: "Argentina", flag: "🇦🇷", primary: "#ffffff", highlight: "#f0f0f0", pattern: "vertical_stripes", patternColor2: "#6cace4" },
  { name: "Armenia", flag: "🇦🇲", primary: "#d80818", highlight: "#e76a74" },
  { name: "Aruba", flag: "🇦🇼", primary: "#3888d8", highlight: "#87b7e7" },
  { name: "Ascension Island", flag: "🇦🇨", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Australia", flag: "🇦🇺", primary: "#d4a017", highlight: "#f0cc5a" },
  { name: "Austria", flag: "🇦🇹", primary: "#c8102e", highlight: "#e06a7a" },
  { name: "Azerbaijan", flag: "🇦🇿", primary: "#08b8e8", highlight: "#6ad4f1" },
  { name: "Bahamas", flag: "🇧🇸", primary: "#f8c828", highlight: "#fade7e" },
  { name: "Bahrain", flag: "🇧🇭", primary: "#c80828", highlight: "#de6a7e" },
  { name: "Bangladesh", flag: "🇧🇩", primary: "#087858", highlight: "#6aae9a" },
  { name: "Barbados", flag: "🇧🇧", primary: "#f8c828", highlight: "#fade7e" },
  { name: "Belarus", flag: "🇧🇾", primary: "#c82838", highlight: "#de7e87" },
  { name: "Belgium", flag: "🇧🇪", primary: "#b8102e", highlight: "#e04a5a" },
  { name: "Belize", flag: "🇧🇿", primary: "#084888", highlight: "#6a91b7" },
  { name: "Benin", flag: "🇧🇯", primary: "#f8d818", highlight: "#fae774" },
  { name: "Bermuda", flag: "🇧🇲", primary: "#d81838", highlight: "#e77487" },
  { name: "Bhutan", flag: "🇧🇹", primary: "#f84808", highlight: "#fa916a" },
  { name: "Bolivia", flag: "🇧🇴", primary: "#007934", highlight: "#4db87a" },
  { name: "Bosnia and Herzegovina", flag: "🇧🇦", primary: "#002395", highlight: "#5a72c0" },
  { name: "Botswana", flag: "🇧🇼", primary: "#78a8d8", highlight: "#aecae7" },
  { name: "Brazil", flag: "🇧🇷", primary: "#f5c518", highlight: "#fde46a" },
  { name: "British Virgin Islands", flag: "🇻🇬", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Brunei", flag: "🇧🇳", primary: "#f8e818", highlight: "#faf174" },
  { name: "Bulgaria", flag: "🇧🇬", primary: "#c81808", highlight: "#de746a" },
  { name: "Burkina Faso", flag: "🇧🇫", primary: "#f83838", highlight: "#fa8787" },
  { name: "Burundi", flag: "🇧🇮", primary: "#28b848", highlight: "#7ed491" },
  { name: "Cambodia", flag: "🇰🇭", primary: "#e80828", highlight: "#f16a7e" },
  { name: "Cameroon", flag: "🇨🇲", primary: "#f8c818", highlight: "#fade74" },
  { name: "Canada", flag: "🇨🇦", primary: "#d80621", highlight: "#f05a6a" },
  { name: "Canary Islands", flag: "🇮🇨", primary: "#f8c808", highlight: "#fade6a" },
  { name: "Cape Verde", flag: "🇨🇻", primary: "#003893", highlight: "#5a7fc0" },
  { name: "Caribbean Netherlands", flag: "🇧🇶", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Cayman Islands", flag: "🇰🇾", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Central African Republic", flag: "🇨🇫", primary: "#f8c808", highlight: "#fade6a" },
  { name: "Chad", flag: "🇹🇩", primary: "#f8c808", highlight: "#fade6a" },
  { name: "Chile", flag: "🇨🇱", primary: "#d82818", highlight: "#e77e74" },
  { name: "China", flag: "🇨🇳", primary: "#d82808", highlight: "#e77e6a" },
  { name: "Christmas Island", flag: "🇨🇽", primary: "#0828b8", highlight: "#6a7ed4" },
  { name: "Cocos (Keeling) Islands", flag: "🇨🇨", primary: "#088808", highlight: "#6ab76a" },
  { name: "Colombia", flag: "🇨🇴", primary: "#fcd116", highlight: "#fde46a" },
  { name: "Comoros", flag: "🇰🇲", primary: "#f8c828", highlight: "#fade7e" },
  { name: "Congo", flag: "🇨🇬", primary: "#d81818", highlight: "#e77474" },
  { name: "Cook Islands", flag: "🇨🇰", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Costa Rica", flag: "🇨🇷", primary: "#c81828", highlight: "#de747e" },
  { name: "Croatia", flag: "🇭🇷", primary: "#ffffff", highlight: "#f0f0f0", pattern: "checkerboard", patternColor2: "#cc0000" },
  { name: "Cuba", flag: "🇨🇺", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Curaçao", flag: "🇨🇼", primary: "#002b7f", highlight: "#5a6fbf" },
  { name: "Cyprus", flag: "🇨🇾", primary: "#d87808", highlight: "#e7ae6a" },
  { name: "Czechia", flag: "🇨🇿", primary: "#d7141a", highlight: "#e86a6a" },
  { name: "Denmark", flag: "🇩🇰", primary: "#c8102e", highlight: "#e06a7a" },
  { name: "Djibouti", flag: "🇩🇯", primary: "#08a828", highlight: "#6aca7e" },
  { name: "Dominica", flag: "🇩🇲", primary: "#087848", highlight: "#6aae91" },
  { name: "Dominican Republic", flag: "🇩🇴", primary: "#c81828", highlight: "#de747e" },
  { name: "DR Congo", flag: "🇨🇩", primary: "#007fff", highlight: "#60a8ff" },
  { name: "Ecuador", flag: "🇪🇨", primary: "#f5c518", highlight: "#fde46a" },
  { name: "Egypt", flag: "🇪🇬", primary: "#c8102e", highlight: "#e06a7a" },
  { name: "El Salvador", flag: "🇸🇻", primary: "#0848a8", highlight: "#6a91ca" },
  { name: "England", flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", primary: "#c8c0b8", highlight: "#f5f2ef" },
  { name: "Equatorial Guinea", flag: "🇬🇶", primary: "#d81818", highlight: "#e77474" },
  { name: "Eritrea", flag: "🇪🇷", primary: "#e80838", highlight: "#f16a87" },
  { name: "Estonia", flag: "🇪🇪", primary: "#080808", highlight: "#6a6a6a" },
  { name: "Eswatini", flag: "🇸🇿", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Ethiopia", flag: "🇪🇹", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Falkland Islands", flag: "🇫🇰", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Faroe Islands", flag: "🇫🇴", primary: "#e82838", highlight: "#f17e87" },
  { name: "Fiji", flag: "🇫🇯", primary: "#58b8e8", highlight: "#9ad4f1" },
  { name: "Finland", flag: "🇫🇮", primary: "#083888", highlight: "#6a87b7" },
  { name: "France", flag: "🇫🇷", primary: "#002395", highlight: "#5a72c0" },
  { name: "French Guiana", flag: "🇬🇫", primary: "#f8d808", highlight: "#fae76a" },
  { name: "French Polynesia", flag: "🇵🇫", primary: "#c81828", highlight: "#de747e" },
  { name: "Gabon", flag: "🇬🇦", primary: "#f8d818", highlight: "#fae774" },
  { name: "Gambia", flag: "🇬🇲", primary: "#d81838", highlight: "#e77487" },
  { name: "Georgia", flag: "🇬🇪", primary: "#f80808", highlight: "#fa6a6a" },
  { name: "Germany", flag: "🇩🇪", primary: "#ffffff", highlight: "#f0f0f0" },
  { name: "Ghana", flag: "🇬🇭", primary: "#c8c0b8", highlight: "#f5f2ef" },
  { name: "Gibraltar", flag: "🇬🇮", primary: "#d80808", highlight: "#e76a6a" },
  { name: "Greece", flag: "🇬🇷", primary: "#0858a8", highlight: "#6a9aca" },
  { name: "Greenland", flag: "🇬🇱", primary: "#c80828", highlight: "#de6a7e" },
  { name: "Grenada", flag: "🇬🇩", primary: "#f8d818", highlight: "#fae774" },
  { name: "Guadeloupe", flag: "🇬🇵", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Guam", flag: "🇬🇺", primary: "#083888", highlight: "#6a87b7" },
  { name: "Guatemala", flag: "🇬🇹", primary: "#4898d8", highlight: "#91c1e7" },
  { name: "Guernsey", flag: "🇬🇬", primary: "#e80828", highlight: "#f16a7e" },
  { name: "Guinea", flag: "🇬🇳", primary: "#f8d818", highlight: "#fae774" },
  { name: "Guinea-Bissau", flag: "🇬🇼", primary: "#f8d818", highlight: "#fae774" },
  { name: "Guyana", flag: "🇬🇾", primary: "#089848", highlight: "#6ac191" },
  { name: "Haiti", flag: "🇭🇹", primary: "#00209f", highlight: "#5a6fd0" },
  { name: "Honduras", flag: "🇭🇳", primary: "#0878d8", highlight: "#6aaee7" },
  { name: "Hong Kong", flag: "🇭🇰", primary: "#d82808", highlight: "#e77e6a" },
  { name: "Hungary", flag: "🇭🇺", primary: "#386848", highlight: "#87a491" },
  { name: "Iceland", flag: "🇮🇸", primary: "#085898", highlight: "#6a9ac1" },
  { name: "India", flag: "🇮🇳", primary: "#f89838", highlight: "#fac187" },
  { name: "Indonesia", flag: "🇮🇩", primary: "#f80808", highlight: "#fa6a6a" },
  { name: "Iran", flag: "🇮🇷", primary: "#c8c0b8", highlight: "#f5f2ef" },
  { name: "Iraq", flag: "🇮🇶", primary: "#007a3d", highlight: "#4dc47a" },
  { name: "Isle of Man", flag: "🇮🇲", primary: "#d81838", highlight: "#e77487" },
  { name: "Israel", flag: "🇮🇱", primary: "#0838b8", highlight: "#6a87d4" },
  { name: "Italy", flag: "🇮🇹", primary: "#0066cc", highlight: "#5a9ee0" },
  { name: "Ivory Coast", flag: "🇨🇮", primary: "#f77f00", highlight: "#f7a84a" },
  { name: "Jamaica", flag: "🇯🇲", primary: "#f5c518", highlight: "#fde46a" },
  { name: "Japan", flag: "🇯🇵", primary: "#002776", highlight: "#5a6fbf" },
  { name: "Jersey", flag: "🇯🇪", primary: "#d81828", highlight: "#e7747e" },
  { name: "Jordan", flag: "🇯🇴", primary: "#c8102e", highlight: "#e06a7a" },
  { name: "Kazakhstan", flag: "🇰🇿", primary: "#08a8c8", highlight: "#6acade" },
  { name: "Kenya", flag: "🇰🇪", primary: "#b80808", highlight: "#d46a6a" },
  { name: "Kiribati", flag: "🇰🇮", primary: "#d81838", highlight: "#e77487" },
  { name: "Kosovo", flag: "🇽🇰", primary: "#244aa5", highlight: "#6a8ad0" },
  { name: "Kuwait", flag: "🇰🇼", primary: "#088848", highlight: "#6ab791" },
  { name: "Kyrgyzstan", flag: "🇰🇬", primary: "#e80828", highlight: "#f16a7e" },
  { name: "Laos", flag: "🇱🇦", primary: "#083878", highlight: "#6a87ae" },
  { name: "Latvia", flag: "🇱🇻", primary: "#982838", highlight: "#c17e87" },
  { name: "Lebanon", flag: "🇱🇧", primary: "#e81828", highlight: "#f1747e" },
  { name: "Lesotho", flag: "🇱🇸", primary: "#0828a8", highlight: "#6a7eca" },
  { name: "Liberia", flag: "🇱🇷", primary: "#b80828", highlight: "#d46a7e" },
  { name: "Libya", flag: "🇱🇾", primary: "#e80818", highlight: "#f16a74" },
  { name: "Liechtenstein", flag: "🇱🇮", primary: "#c80818", highlight: "#de6a74" },
  { name: "Lithuania", flag: "🇱🇹", primary: "#f8b818", highlight: "#fad474" },
  { name: "Luxembourg", flag: "🇱🇺", primary: "#0898d8", highlight: "#6ac1e7" },
  { name: "Macau", flag: "🇲🇴", primary: "#088868", highlight: "#6ab7a4" },
  { name: "Madagascar", flag: "🇲🇬", primary: "#087838", highlight: "#6aae87" },
  { name: "Malawi", flag: "🇲🇼", primary: "#288828", highlight: "#7eb77e" },
  { name: "Malaysia", flag: "🇲🇾", primary: "#c80808", highlight: "#de6a6a" },
  { name: "Maldives", flag: "🇲🇻", primary: "#c80828", highlight: "#de6a7e" },
  { name: "Mali", flag: "🇲🇱", primary: "#f8d818", highlight: "#fae774" },
  { name: "Malta", flag: "🇲🇹", primary: "#c81828", highlight: "#de747e" },
  { name: "Marshall Islands", flag: "🇲🇭", primary: "#083898", highlight: "#6a87c1" },
  { name: "Martinique", flag: "🇲🇶", primary: "#e80818", highlight: "#f16a74" },
  { name: "Mauritania", flag: "🇲🇷", primary: "#086838", highlight: "#6aa487" },
  { name: "Mauritius", flag: "🇲🇺", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Mayotte", flag: "🇾🇹", primary: "#f8f8f8", highlight: "#fafafa" },
  { name: "Mexico", flag: "🇲🇽", primary: "#006847", highlight: "#4db88a" },
  { name: "Micronesia", flag: "🇫🇲", primary: "#68a8d8", highlight: "#a4cae7" },
  { name: "Moldova", flag: "🇲🇩", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Monaco", flag: "🇲🇨", primary: "#d81838", highlight: "#e77487" },
  { name: "Mongolia", flag: "🇲🇳", primary: "#c82828", highlight: "#de7e7e" },
  { name: "Montenegro", flag: "🇲🇪", primary: "#c80808", highlight: "#de6a6a" },
  { name: "Montserrat", flag: "🇲🇸", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Morocco", flag: "🇲🇦", primary: "#8b0000", highlight: "#c44040" },
  { name: "Mozambique", flag: "🇲🇿", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Myanmar", flag: "🇲🇲", primary: "#f8c808", highlight: "#fade6a" },
  { name: "Namibia", flag: "🇳🇦", primary: "#d80838", highlight: "#e76a87" },
  { name: "Nauru", flag: "🇳🇷", primary: "#083888", highlight: "#6a87b7" },
  { name: "Nepal", flag: "🇳🇵", primary: "#d81838", highlight: "#e77487" },
  { name: "Netherlands", flag: "🇳🇱", primary: "#f36c21", highlight: "#f7a05a" },
  { name: "New Caledonia", flag: "🇳🇨", primary: "#2a2a2a", highlight: "#5a5a5a" },
  { name: "New Zealand", flag: "🇳🇿", primary: "#1a1a1a", highlight: "#555555" },
  { name: "Nicaragua", flag: "🇳🇮", primary: "#0868c8", highlight: "#6aa4de" },
  { name: "Niger", flag: "🇳🇪", primary: "#e85808", highlight: "#f19a6a" },
  { name: "Nigeria", flag: "🇳🇬", primary: "#088858", highlight: "#6ab79a" },
  { name: "Niue", flag: "🇳🇺", primary: "#f8c818", highlight: "#fade74" },
  { name: "Norfolk Island", flag: "🇳🇫", primary: "#087838", highlight: "#6aae87" },
  { name: "North Korea", flag: "🇰🇵", primary: "#e81828", highlight: "#f1747e" },
  { name: "North Macedonia", flag: "🇲🇰", primary: "#ce2028", highlight: "#e07a7a" },
  { name: "Northern Mariana Islands", flag: "🇲🇵", primary: "#0868b8", highlight: "#6aa4d4" },
  { name: "Norway", flag: "🇳🇴", primary: "#ba0c2f", highlight: "#e06070" },
  { name: "Oman", flag: "🇴🇲", primary: "#d81818", highlight: "#e77474" },
  { name: "Pakistan", flag: "🇵🇰", primary: "#083818", highlight: "#6a8774" },
  { name: "Palau", flag: "🇵🇼", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Palestine", flag: "🇵🇸", primary: "#080808", highlight: "#6a6a6a" },
  { name: "Panama", flag: "🇵🇦", primary: "#d21034", highlight: "#e86a7a" },
  { name: "Papua New Guinea", flag: "🇵🇬", primary: "#080808", highlight: "#6a6a6a" },
  { name: "Paraguay", flag: "🇵🇾", primary: "#d52b1e", highlight: "#e8746c" },
  { name: "Peru", flag: "🇵🇪", primary: "#d80818", highlight: "#e76a74" },
  { name: "Philippines", flag: "🇵🇭", primary: "#c80818", highlight: "#de6a74" },
  { name: "Pitcairn Islands", flag: "🇵🇳", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Poland", flag: "🇵🇱", primary: "#dc143c", highlight: "#e86a7a" },
  { name: "Portugal", flag: "🇵🇹", primary: "#8b0000", highlight: "#c44040" },
  { name: "Puerto Rico", flag: "🇵🇷", primary: "#0858f8", highlight: "#6a9afa" },
  { name: "Qatar", flag: "🇶🇦", primary: "#8a1538", highlight: "#b85a6a" },
  { name: "Republic of Ireland", flag: "🇮🇪", primary: "#169b62", highlight: "#5ad090" },
  { name: "Romania", flag: "🇷🇴", primary: "#f5c518", highlight: "#fde46a" },
  { name: "Russia", flag: "🇷🇺", primary: "#d82818", highlight: "#e77e74" },
  { name: "Rwanda", flag: "🇷🇼", primary: "#f8c808", highlight: "#fade6a" },
  { name: "Réunion", flag: "🇷🇪", primary: "#f80808", highlight: "#fa6a6a" },
  { name: "St. Barthélemy", flag: "🇧🇱", primary: "#f8f8f8", highlight: "#fafafa" },
  { name: "St. Helena", flag: "🇸🇭", primary: "#082888", highlight: "#6a7eb7" },
  { name: "St. Kitts and Nevis", flag: "🇰🇳", primary: "#c80818", highlight: "#de6a74" },
  { name: "St. Lucia", flag: "🇱🇨", primary: "#58c8f8", highlight: "#9adefa" },
  { name: "St. Martin", flag: "🇲🇫", primary: "#e82838", highlight: "#f17e87" },
  { name: "St. Pierre and Miquelon", flag: "🇵🇲", primary: "#0898c8", highlight: "#6ac1de" },
  { name: "St. Vincent and the Grenadines", flag: "🇻🇨", primary: "#f8d818", highlight: "#fae774" },
  { name: "Samoa", flag: "🇼🇸", primary: "#c80828", highlight: "#de6a7e" },
  { name: "San Marino", flag: "🇸🇲", primary: "#48a8d8", highlight: "#91cae7" },
  { name: "Sark", flag: "🇨🇶", primary: "#d80818", highlight: "#e76a74" },
  { name: "Saudi Arabia", flag: "🇸🇦", primary: "#004d25", highlight: "#2a7a4a" },
  { name: "Scotland", flag: "🏴󠁧󠁢󠁳󠁣󠁴󠁿", primary: "#1a2253", highlight: "#3a4a8a" },
  { name: "Senegal", flag: "🇸🇳", primary: "#00853f", highlight: "#4dc47a" },
  { name: "Serbia", flag: "🇷🇸", primary: "#083868", highlight: "#6a87a4" },
  { name: "Seychelles", flag: "🇸🇨", primary: "#d82828", highlight: "#e77e7e" },
  { name: "Sierra Leone", flag: "🇸🇱", primary: "#28b848", highlight: "#7ed491" },
  { name: "Singapore", flag: "🇸🇬", primary: "#e82838", highlight: "#f17e87" },
  { name: "Sint Maarten", flag: "🇸🇽", primary: "#d81818", highlight: "#e77474" },
  { name: "Slovakia", flag: "🇸🇰", primary: "#0b4ea2", highlight: "#5a8ad0" },
  { name: "Slovenia", flag: "🇸🇮", primary: "#e81818", highlight: "#f17474" },
  { name: "Solomon Islands", flag: "🇸🇧", primary: "#0858b8", highlight: "#6a9ad4" },
  { name: "Somalia", flag: "🇸🇴", primary: "#3878d8", highlight: "#87aee7" },
  { name: "South Africa", flag: "🇿🇦", primary: "#f5c518", highlight: "#fde46a" },
  { name: "South Korea", flag: "🇰🇷", primary: "#cd2e3a", highlight: "#e07a80" },
  { name: "South Sudan", flag: "🇸🇸", primary: "#087828", highlight: "#6aae7e" },
  { name: "Spain", flag: "🇪🇸", primary: "#c60b1e", highlight: "#e85a6a" },
  { name: "Sri Lanka", flag: "🇱🇰", primary: "#e87808", highlight: "#f1ae6a" },
  { name: "Sudan", flag: "🇸🇩", primary: "#080808", highlight: "#6a6a6a" },
  { name: "Suriname", flag: "🇸🇷", primary: "#c8102e", highlight: "#e06a7a" },
  { name: "Sweden", flag: "🇸🇪", primary: "#f5c518", highlight: "#fde46a" },
  { name: "Switzerland", flag: "🇨🇭", primary: "#aa0000", highlight: "#d44a4a" },
  { name: "Syria", flag: "🇸🇾", primary: "#080808", highlight: "#6a6a6a" },
  { name: "São Tomé and Príncipe", flag: "🇸🇹", primary: "#f8c808", highlight: "#fade6a" },
  { name: "Taiwan", flag: "🇹🇼", primary: "#f80808", highlight: "#fa6a6a" },
  { name: "Tajikistan", flag: "🇹🇯", primary: "#085808", highlight: "#6a9a6a" },
  { name: "Tanzania", flag: "🇹🇿", primary: "#0898d8", highlight: "#6ac1e7" },
  { name: "Thailand", flag: "🇹🇭", primary: "#e81818", highlight: "#f17474" },
  { name: "Timor-Leste", flag: "🇹🇱", primary: "#d82818", highlight: "#e77e74" },
  { name: "Togo", flag: "🇹🇬", primary: "#f8c808", highlight: "#fade6a" },
  { name: "Tokelau", flag: "🇹🇰", primary: "#f8c808", highlight: "#fade6a" },
  { name: "Tonga", flag: "🇹🇴", primary: "#c80808", highlight: "#de6a6a" },
  { name: "Trinidad and Tobago", flag: "🇹🇹", primary: "#d81838", highlight: "#e77487" },
  { name: "Tristan da Cunha", flag: "🇹🇦", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Tunisia", flag: "🇹🇳", primary: "#c8102e", highlight: "#e06a7a" },
  { name: "Turkey", flag: "🇹🇷", primary: "#e30a17", highlight: "#f06a6a" },
  { name: "Turkmenistan", flag: "🇹🇲", primary: "#28b868", highlight: "#7ed4a4" },
  { name: "Turks and Caicos Islands", flag: "🇹🇨", primary: "#082888", highlight: "#6a7eb7" },
  { name: "Tuvalu", flag: "🇹🇻", primary: "#5898b8", highlight: "#9ac1d4" },
  { name: "U.S. Virgin Islands", flag: "🇻🇮", primary: "#f8f8f8", highlight: "#fafafa" },
  { name: "Uganda", flag: "🇺🇬", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Ukraine", flag: "🇺🇦", primary: "#f5c518", highlight: "#fde46a" },
  { name: "United Arab Emirates", flag: "🇦🇪", primary: "#f80808", highlight: "#fa6a6a" },
  { name: "United Kingdom", flag: "🇬🇧", primary: "#c81828", highlight: "#de747e" },
  { name: "Uruguay", flag: "🇺🇾", primary: "#5bc0eb", highlight: "#a0ddf7" },
  { name: "USA", flag: "🇺🇸", primary: "#ffffff", highlight: "#f0f0f0" },
  { name: "Uzbekistan", flag: "🇺🇿", primary: "#0099b5", highlight: "#5ac4d0" },
  { name: "Vanuatu", flag: "🇻🇺", primary: "#d81838", highlight: "#e77487" },
  { name: "Vatican City", flag: "🇻🇦", primary: "#f8e808", highlight: "#faf16a" },
  { name: "Venezuela", flag: "🇻🇪", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Vietnam", flag: "🇻🇳", primary: "#d82818", highlight: "#e77e74" },
  { name: "Wales", flag: "🏴󠁧󠁢󠁷󠁬󠁳󠁿", primary: "#c8102e", highlight: "#e06a7a" },
  { name: "Wallis and Futuna", flag: "🇼🇫", primary: "#e82838", highlight: "#f17e87" },
  { name: "Western Sahara", flag: "🇪🇭", primary: "#080808", highlight: "#6a6a6a" },
  { name: "Yemen", flag: "🇾🇪", primary: "#080808", highlight: "#6a6a6a" },
  { name: "Zambia", flag: "🇿🇲", primary: "#289808", highlight: "#7ec16a" },
  { name: "Zimbabwe", flag: "🇿🇼", primary: "#f8d808", highlight: "#fae76a" },
  { name: "Åland Islands", flag: "🇦🇽", primary: "#f8c808", highlight: "#fade6a" },
];


const COLORS = {
  bg: "#0a0e17",
  ground: "#1a1f2e",
  groundLine: "#d4a843",
  ball: "#ffffff",
  score: "#d4a843",
  text: "#e0e0e0",
  dimText: "#6a7080",
  goalPost: "#c0c0c0",
  goalNet: "rgba(255,255,255,0.08)",
};

// Plain colours, for anyone who'd rather play as a club than a country.
const COLOR_TEAMS = [
  ["Red", "#d62828", "#ec6a6a"], ["Blue", "#1f5fd6", "#6a95ea"], ["Sky Blue", "#6cb4ee", "#a9d4f6"],
  ["Navy", "#1b2a5c", "#4a5d9a"], ["Green", "#1e8a3c", "#5cba76"], ["Lime", "#8fd13a", "#bfe88a"],
  ["Yellow", "#f5d10f", "#fae37a"], ["Gold", "#c9a227", "#e0c56e"], ["Orange", "#f07c18", "#f6ac6a"],
  ["Purple", "#6a2ea0", "#9d6cc9"], ["Claret", "#7a1f3d", "#b05a78"], ["Pink", "#f06aa6", "#f6a6ca"],
  ["Teal", "#138a8a", "#5cbaba"], ["White", "#f2f2f2", "#ffffff"], ["Black", "#1a1a1a", "#5a5a5a"],
  ["Gray", "#8a8f98", "#b8bcc2"],
].map(([name, primary, highlight]) => ({ name, flag: null, primary, highlight }));

// Edge for a colour dot, in the team's own colour: a lighter tint for dark colours (so Black and
// Navy stand out on the dark background), a darker shade for everything else (so White stays white).
function ringColor(team) {
  const h = team.primary.replace("#", "");
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  if ((0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.35) return team.highlight;
  const d = v => Math.round(v * 0.68).toString(16).padStart(2, "0");
  return `#${d(r)}${d(g)}${d(b)}`;
}

// Flag emoji go through this font stack. On Windows, index.html loads a flag font under this name;
// everywhere else the name doesn't exist and the system emoji font is used.
const FLAG_FONT = '"Twemoji Country Flags", sans-serif';

// A team's mark: its flag emoji, or a colour dot for the plain-colour teams. Centred on (x, y).
function drawMark(ctx, team, x, y, size) {
  if (team.flag) {
    ctx.save(); ctx.font = `${size}px ${FLAG_FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(team.flag, x, y); ctx.restore(); return;
  }
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, size * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = team.primary; ctx.fill();
  ctx.lineWidth = Math.max(2, size * 0.06); ctx.strokeStyle = ringColor(team); ctx.stroke(); ctx.restore();
}

function Swatch({ team, size = 16 }) {
  return team.flag ? <span style={{ fontSize: size, fontFamily: FLAG_FONT }}>{team.flag}</span>
    : <span style={{ display: "inline-block", width: size * 0.8, height: size * 0.8, borderRadius: "50%", background: team.primary, border: `2px solid ${ringColor(team)}`, flexShrink: 0 }} />;
}

// Other names people might type.
const SEARCH_ALSO = {
  "USA": "united states america us", "United Kingdom": "uk great britain", "Ivory Coast": "cote d'ivoire côte",
  "DR Congo": "democratic republic", "Republic of Ireland": "ireland eire", "Czechia": "czech republic",
  "Turkey": "türkiye turkiye", "Eswatini": "swaziland", "Myanmar": "burma", "Cape Verde": "cabo verde",
  "Netherlands": "holland", "South Korea": "korea", "North Korea": "korea", "Bosnia and Herzegovina": "bosnia",
};

// Tap to open a searchable list of every team.
function CountryPicker({ value, onChange, teams, style }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const colors = teams === COLOR_TEAMS;
  const query = q.trim().toLowerCase();
  const words = (c) => (c.name + " " + (SEARCH_ALSO[c.name] || "")).toLowerCase();
  const list = !query ? teams : [
    ...teams.filter(c => c.name.toLowerCase().startsWith(query)),
    ...teams.filter(c => !c.name.toLowerCase().startsWith(query) && words(c).includes(query)),
  ];
  const pick = (c) => { onChange(c); setOpen(false); setQ(""); };
  return (
    <>
      <button onClick={() => setOpen(true)} style={{ ...style, textAlign: "left", display: "flex", alignItems: "center", gap: 6, overflow: "hidden", whiteSpace: "nowrap" }}>
        <Swatch team={value} size={14} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", flex: 1 }}>{value.name}</span><span style={{ opacity: 0.5, fontSize: 10 }}>▼</span>
      </button>
      {open && (
        <div onClick={() => { setOpen(false); setQ(""); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 1000, display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "60px 12px 12px" }}>
          <div onClick={e => e.stopPropagation()} style={{ background: COLORS.bg, border: `1px solid ${COLORS.groundLine}55`, borderRadius: 10, width: "100%", maxWidth: 360, maxHeight: "70vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={colors ? "Search colors..." : "Search countries..."}
              onKeyDown={e => { if (e.key === "Enter" && list[0]) pick(list[0]); if (e.key === "Escape") { setOpen(false); setQ(""); } }}
              style={{ background: COLORS.ground, color: COLORS.text, border: "none", borderBottom: `1px solid ${COLORS.groundLine}55`, padding: "12px 14px", fontSize: 16, fontFamily: "Oswald, sans-serif", outline: "none" }} />
            <div style={{ overflowY: "auto" }}>
              {list.map(c => (
                <button key={c.name} onClick={() => pick(c)} style={{ display: "flex", gap: 10, alignItems: "center", width: "100%", background: c.name === value.name ? COLORS.ground : "transparent", border: "none", borderBottom: "1px solid #ffffff0a", color: COLORS.text, padding: "10px 14px", fontSize: 15, fontFamily: "Oswald, sans-serif", cursor: "pointer", textAlign: "left" }}>
                  <Swatch team={c} size={20} />{c.name}
                </button>
              ))}
              {list.length === 0 && <div style={{ padding: 14, color: COLORS.dimText, fontSize: 14 }}>No matches</div>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const FS_BAR = 76;   // height of the control bar under the field on a sideways phone

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export default function SlimeSoccer() {
  const canvasRef = useRef(null);
  const gameRef = useRef(null);
  const keysRef = useRef({});
  const animRef = useRef(null);
  const [scores, setScores] = useState({ p1: 0, p2: 0 });
  const [gameState, setGameState] = useState("menu");
  const [winner, setWinner] = useState(null);
  const [isMobile, setIsMobile] = useState(false);
  const mobileRef = useRef({ left: false, right: false, jump: false });
  const mobileRef2 = useRef({ left: false, right: false, jump: false });
  const lastDirRef = useRef(null);
  const lastDirRef2 = useRef(null);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const [gameMode, setGameMode] = useState("1p"); // "1p", "2p", "sim"
  const gameModeRef = useRef("1p");
  const scoreColor = (country) => {
    const hex = country.primary.replace("#", "");
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance < 0.25 ? country.highlight : country.primary;
  };

  // Persistent stats
  const STATS_KEY = "slime-soccer-stats";
  const defaultStats = { wins: 0, losses: 0, cleanSheets: 0, currentStreak: 0, longestStreak: 0, goalsFor: 0, goalsAgainst: 0 };
  const [stats, setStats] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STATS_KEY));
      return saved ? { ...defaultStats, ...saved } : { ...defaultStats };
    } catch { return { ...defaultStats }; }
  });
  const saveStats = (newStats) => {
    setStats(newStats);
    try { localStorage.setItem(STATS_KEY, JSON.stringify(newStats)); } catch {}
  };
  const goalCelebRef = useRef(null); // { scorer, country, timer }
  const screenShakeRef = useRef(0);
  const countdownRef = useRef(0);
  const [canvasScale, setCanvasScale] = useState(1);
  const [isLandscape, setIsLandscape] = useState(false);
  const [fsScale, setFsScale] = useState(1);            // canvas scale when a phone is sideways (full screen)
  const containerRef = useRef(null);
  const gameStateRef = useRef(gameState);
  const [initialCountries] = useState(() => {
    const i = Math.floor(Math.random() * COUNTRIES.length);
    let j;
    do { j = Math.floor(Math.random() * COUNTRIES.length); } while (j === i);
    return [COUNTRIES[i], COUNTRIES[j]];
  });
  const [p1Country, setP1Country] = useState(initialCountries[0]);
  const [p2Country, setP2Country] = useState(initialCountries[1]);
  const p1CountryRef = useRef(p1Country);
  const p2CountryRef = useRef(p2Country);

  useEffect(() => { p1CountryRef.current = p1Country; }, [p1Country]);
  useEffect(() => { p2CountryRef.current = p2Country; }, [p2Country]);

  const goalTop = G.GROUND_Y - G.GOAL_HEIGHT;

  const makeBall = useCallback(() => ({
    x: G.WIDTH / 2 + (Math.random() - 0.5) * 20,
    y: 140 + Math.random() * 30,
    vx: (Math.random() - 0.5) * 1.5,
    vy: -1 - Math.random() * 0.5,
    r: G.BALL_RADIUS,
  }), []);

  const makeSlime = useCallback((x, isP1) => ({
    x, y: G.GROUND_Y, vx: 0, vy: 0, r: G.SLIME_RADIUS, grounded: true, isP1,
  }), []);

  const aiStyleRef = useRef({ p1: null, p2: null });

  const randomAIStyle = () => ({
    offsetX: (Math.random() - 0.5) * 40,
    aggression: 0.85 + Math.random() * 0.15,
    speedMult: 0.86 + Math.random() * 0.07,
    jumpEagerness: 60 + Math.random() * 35,
    guardDist: 30 + Math.random() * 25,
  });

  const initGame = useCallback(() => {
    aiStyleRef.current = { p1: randomAIStyle(), p2: randomAIStyle() };
    gameRef.current = {
      p1: makeSlime(250, true),
      p2: makeSlime(550, false),
      ball: makeBall(),
      scores: { p1: 0, p2: 0 },
      freeze: 0,
    };
    setScores({ p1: 0, p2: 0 });
    setWinner(null);
  }, [makeSlime, makeBall]);

  const runAI = useCallback((slime, ball, isP1) => {
    const style = isP1 ? aiStyleRef.current.p1 : aiStyleRef.current.p2;
    if (!style) return;

    const ownGoalX = isP1 ? G.GOAL_WIDTH : G.WIDTH - G.GOAL_WIDTH;
    const ballOnMySide = isP1 ? (ball.x < G.WIDTH / 2) : (ball.x > G.WIDTH / 2);
    const minX = G.GOAL_WIDTH + slime.r;
    const maxX = G.WIDTH - G.GOAL_WIDTH - slime.r;

    // Attack side: P1 should be LEFT of ball to hit it RIGHT, P2 opposite
    const onCorrectSide = isP1 ? (slime.x < ball.x - 10) : (slime.x > ball.x + 10);
    const onWrongSide = isP1 ? (slime.x > ball.x - 5) : (slime.x < ball.x + 5);

    // Zones
    const inDefensiveZone = isP1 ? (ball.x < G.WIDTH * 0.35) : (ball.x > G.WIDTH * 0.65);
    const ballMovingToOwnGoal = isP1 ? (ball.vx < -1.5) : (ball.vx > 1.5);
    const ballAirborne = ball.y < G.GROUND_Y - 40;
    const distToBall = Math.abs(ball.x - slime.x);

    let targetX;
    let suppressJump = false;
    const off = style.offsetX;

    // Predict where ball will land
    let predX = ball.x;
    let predTime = 999;
    if (ball.y < G.GROUND_Y - 10) {
      let simX = ball.x, simY = ball.y, simVx = ball.vx, simVy = ball.vy;
      for (let i = 0; i < 80; i++) {
        simVy += G.GRAVITY;
        simX += simVx;
        simY += simVy;
        if (simX < 0 || simX > G.WIDTH) simVx *= -1;
        if (simY >= G.GROUND_Y) { predX = simX; predTime = i; break; }
      }
    }
    predX = clamp(predX, minX, maxX);

    // Desperation save: ball is BEHIND us heading toward goal
    const ballBehind = isP1 ? (ball.x < slime.x - 15) : (ball.x > slime.x + 15);
    const ballInDanger = isP1 ? (ball.x < G.WIDTH * 0.25) : (ball.x > G.WIDTH * 0.75);
    const desperationSave = ballBehind && ballAirborne && ballInDanger && distToBall < 140;

    if (desperationSave) {
      // Chase ball - jump to deflect it ANY direction (better than letting it in)
      targetX = ball.x;
      if (distToBall < 55 && slime.grounded && ball.y < slime.y - 10) {
        slime.vy = G.JUMP_FORCE;
        slime.grounded = false;
      }
    }
    // WRONG SIDE: Always go around, never engage
    else if (onWrongSide && distToBall < 120) {
      const clearance = 60 + (ballAirborne ? 20 : 0);
      targetX = isP1 ? ball.x - clearance : ball.x + clearance;
      targetX = clamp(targetX, minX, maxX);
      suppressJump = true;
    }
    // Ball on my side, I'm on correct side - ATTACK
    else if (ballOnMySide && onCorrectSide) {
      const approach = 25 * style.aggression;
      targetX = isP1 ? predX + approach + off : predX - approach + off;
    }
    // Ball on my side, wrong side but far enough - go around
    else if (ballOnMySide && onWrongSide) {
      const clearance = 55;
      targetX = isP1 ? ball.x - clearance : ball.x + clearance;
      targetX = clamp(targetX, minX, maxX);
      suppressJump = true;
    }
    // Ball on my side, roughly under it
    else if (ballOnMySide) {
      targetX = isP1 ? predX + 20 + off : predX - 20 + off;
    }
    // Ball on opponent's side moving away - guard
    else if (!ballOnMySide && (isP1 ? ball.vx > 0 : ball.vx < 0)) {
      targetX = isP1 ? ownGoalX + slime.r + style.guardDist : ownGoalX - slime.r - style.guardDist;
    }
    // Ball on opponent's side but coming back - push up
    else {
      const chase = 15 * style.aggression;
      targetX = clamp(isP1 ? ball.x + chase + off : ball.x - chase + off, minX, maxX);
    }

    targetX = clamp(targetX, minX, maxX);

    const deadzone = 14;
    const speed = G.SLIME_SPEED * style.speedMult;
    const dist = targetX - slime.x;
    if (Math.abs(dist) > deadzone) {
      const rampDist = 40;
      const factor = Math.min(1, Math.abs(dist) / rampDist);
      slime.vx = Math.sign(dist) * speed * (0.4 + 0.6 * factor);
    } else {
      slime.vx = 0;
    }

    // Jump: ONLY when on correct side and well positioned to hit forward
    const absDx = Math.abs(ball.x - slime.x);
    const canJump = !suppressJump && slime.grounded && ball.y < slime.y - 30 && ball.y > 80;
    if (canJump && absDx < style.jumpEagerness && onCorrectSide) {
      const wouldHitForward = isP1 ? (slime.x < ball.x) : (slime.x > ball.x);
      if (wouldHitForward) {
        slime.vy = G.JUMP_FORCE;
        slime.grounded = false;
      }
    }
  }, []);

  const handleGoal = useCallback((scorer) => {
    const game = gameRef.current;
    const ballY = game.ball.y;

    game.scores[scorer]++;
    setScores({ ...game.scores });

    const country = scorer === "p1" ? p1CountryRef.current : p2CountryRef.current;
    goalCelebRef.current = { scorer, country, timer: 90 };
    screenShakeRef.current = 12;

    if (game.scores[scorer] >= G.WINNING_SCORE) {
      game.ball = makeBall();
      game.freeze = 90;

      // Record stats (1P mode only)
      if (gameModeRef.current === "1p") {
        const p1Score = game.scores.p1;
        const p2Score = game.scores.p2;
        const won = scorer === "p1";
        setStats(prev => {
          const s = { ...prev };
          s.goalsFor += p1Score;
          s.goalsAgainst += p2Score;
          if (won) {
            s.wins++;
            s.currentStreak++;
            if (s.currentStreak > s.longestStreak) s.longestStreak = s.currentStreak;
            if (p2Score === 0) s.cleanSheets++;
          } else {
            s.losses++;
            s.currentStreak = 0;
          }
          try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch {}
          return s;
        });
      }

      setTimeout(() => {
        goalCelebRef.current = null;
        setWinner(scorer);
        setGameState("gameover");
      }, 1500);
      setGameState("scored");
      return;
    }

    game.ball = makeBall();
    game.p1 = makeSlime(250, true);
    game.p2 = makeSlime(550, false);
    game.freeze = 90;
    keysRef.current = {};
    lastDirRef.current = null;
    lastDirRef2.current = null;
    setGameState("scored");
    setTimeout(() => setGameState("playing"), 1500);
  }, [makeBall, makeSlime]);

  const update = useCallback(() => {
    const game = gameRef.current;
    if (!game || pausedRef.current) return;
    if (game.freeze > 0) {
      game.freeze--;
      if (goalCelebRef.current) {
        goalCelebRef.current.timer--;
        if (goalCelebRef.current.timer <= 0) goalCelebRef.current = null;
      }
      return;
    }

    const { p1, p2, ball } = game;
    const keys = keysRef.current;
    const mc = mobileRef.current;

    // P1 controls: WASD + arrows (1P) or WASD only (2P) + mobile; AI in sim
    if (gameModeRef.current === "sim") {
      runAI(p1, ball, true);
    } else {
      const p1Left = keys["a"] || mc.left || (gameModeRef.current === "1p" && keys["arrowleft"]);
      const p1Right = keys["d"] || mc.right || (gameModeRef.current === "1p" && keys["arrowright"]);
      if (p1Left && p1Right) {
        p1.vx = lastDirRef.current === "right" ? G.SLIME_SPEED : -G.SLIME_SPEED;
      } else if (p1Left) {
        p1.vx = -G.SLIME_SPEED;
      } else if (p1Right) {
        p1.vx = G.SLIME_SPEED;
      } else {
        p1.vx = 0;
      }
      if ((keys["w"] || mc.jump || (gameModeRef.current === "1p" && keys["arrowup"])) && p1.grounded) {
        p1.vy = G.JUMP_FORCE;
        p1.grounded = false;
      }
    }

    // P2: AI or human controls
    if (gameModeRef.current === "2p") {
      const mc2 = mobileRef2.current;
      const p2Left = keys["arrowleft"] || mc2.left;
      const p2Right = keys["arrowright"] || mc2.right;
      if (p2Left && p2Right) {
        p2.vx = lastDirRef2.current === "right" ? G.SLIME_SPEED : -G.SLIME_SPEED;
      } else if (p2Left) {
        p2.vx = -G.SLIME_SPEED;
      } else if (p2Right) {
        p2.vx = G.SLIME_SPEED;
      } else {
        p2.vx = 0;
      }
      if ((keys["arrowup"] || mc2.jump) && p2.grounded) {
        p2.vy = G.JUMP_FORCE;
        p2.grounded = false;
      }
    } else {
      runAI(p2, ball, false);
    }

    [p1, p2].forEach(s => {
      s.vy += G.GRAVITY;
      s.x += s.vx;
      s.y += s.vy;
      if (s.y >= G.GROUND_Y) { s.y = G.GROUND_Y; s.vy = 0; s.grounded = true; }
      s.x = clamp(s.x, G.GOAL_WIDTH + s.r, G.WIDTH - G.GOAL_WIDTH - s.r);
    });

    ball.vy += G.GRAVITY;
    ball.x += ball.vx;
    ball.y += ball.vy;

    const spd = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (spd > G.MAX_BALL_SPEED) {
      ball.vx = (ball.vx / spd) * G.MAX_BALL_SPEED;
      ball.vy = (ball.vy / spd) * G.MAX_BALL_SPEED;
    }

    // Goal detection - ball CENTER must be inside goal area and below crossbar
    if (ball.x <= G.GOAL_WIDTH && ball.y > goalTop + G.GOAL_POST_W && ball.y < G.GROUND_Y) {
      handleGoal("p2"); return;
    }
    if (ball.x >= G.WIDTH - G.GOAL_WIDTH && ball.y > goalTop + G.GOAL_POST_W && ball.y < G.GROUND_Y) {
      handleGoal("p1"); return;
    }

    // Walls
    if (ball.x - ball.r < 0) { ball.x = ball.r; ball.vx = Math.abs(ball.vx) * G.BALL_BOUNCE; }
    if (ball.x + ball.r > G.WIDTH) { ball.x = G.WIDTH - ball.r; ball.vx = -Math.abs(ball.vx) * G.BALL_BOUNCE; }
    if (ball.y - ball.r < 0) { ball.y = ball.r; ball.vy = Math.abs(ball.vy) * G.BALL_BOUNCE; }
    if (ball.y + ball.r >= G.GROUND_Y) {
      ball.y = G.GROUND_Y - ball.r;
      ball.vy = -Math.abs(ball.vy) * G.BALL_BOUNCE;
      ball.vx *= 0.92;
      if (Math.abs(ball.vy) < 1.5) ball.vy = 0;
    }

    // Goal post collisions - only block ball above goal opening
    // Left goal crossbar
    if (ball.x - ball.r < G.GOAL_WIDTH + G.GOAL_POST_W &&
        ball.y + ball.r > goalTop - G.GOAL_POST_W && ball.y + ball.r < goalTop + G.GOAL_POST_W &&
        ball.x + ball.r > 0 && ball.vy > 0) {
      ball.y = goalTop - G.GOAL_POST_W - ball.r;
      ball.vy = -Math.abs(ball.vy) * G.BALL_BOUNCE;
    }
    // Left goal front post - only ABOVE goal opening
    if (ball.x + ball.r > G.GOAL_WIDTH - G.GOAL_POST_W && ball.x - ball.r < G.GOAL_WIDTH + G.GOAL_POST_W &&
        ball.y + ball.r > 0 && ball.y + ball.r < goalTop) {
      if (ball.vx < 0) { ball.x = G.GOAL_WIDTH + G.GOAL_POST_W + ball.r; ball.vx = Math.abs(ball.vx) * G.BALL_BOUNCE; }
    }

    // Right goal crossbar
    if (ball.x + ball.r > G.WIDTH - G.GOAL_WIDTH - G.GOAL_POST_W &&
        ball.y + ball.r > goalTop - G.GOAL_POST_W && ball.y + ball.r < goalTop + G.GOAL_POST_W &&
        ball.x - ball.r < G.WIDTH && ball.vy > 0) {
      ball.y = goalTop - G.GOAL_POST_W - ball.r;
      ball.vy = -Math.abs(ball.vy) * G.BALL_BOUNCE;
    }
    // Right goal front post - only ABOVE goal opening
    if (ball.x - ball.r < G.WIDTH - G.GOAL_WIDTH + G.GOAL_POST_W && ball.x + ball.r > G.WIDTH - G.GOAL_WIDTH - G.GOAL_POST_W &&
        ball.y + ball.r > 0 && ball.y + ball.r < goalTop) {
      if (ball.vx > 0) { ball.x = G.WIDTH - G.GOAL_WIDTH - G.GOAL_POST_W - ball.r; ball.vx = -Math.abs(ball.vx) * G.BALL_BOUNCE; }
    }

    // Ball-slime collision
    [p1, p2].forEach(s => {
      const sx = s.x, sy = s.y - 10;
      const dx = ball.x - sx, dy = ball.y - sy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const minDist = s.r + ball.r;

      if (dist < minDist && dy <= 10) {
        const nx = dx / dist, ny = dy / dist;
        const overlap = minDist - dist;
        ball.x += nx * overlap;
        ball.y += ny * overlap;

        const dvx = ball.vx - s.vx;
        const dvy = ball.vy - s.vy;
        const dot = dvx * nx + dvy * ny;

        ball.vx = (ball.vx - dot * nx) * G.BALL_SLIME_BOUNCE + s.vx * 0.35;
        ball.vy = (ball.vy - dot * ny) * G.BALL_SLIME_BOUNCE + s.vy * 0.35;
        if (ball.vy > -2) ball.vy = -3;
      }
    });
  }, [runAI, handleGoal, goalTop]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const game = gameRef.current;
    const c1 = p1CountryRef.current;
    const c2 = p2CountryRef.current;

    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, G.WIDTH, G.HEIGHT);

    // Screen shake
    ctx.save();
    if (screenShakeRef.current > 0) {
      const intensity = screenShakeRef.current;
      ctx.translate((Math.random() - 0.5) * intensity, (Math.random() - 0.5) * intensity);
      screenShakeRef.current = Math.max(0, intensity - 0.8);
    }

    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(0, G.GROUND_Y, G.WIDTH, G.HEIGHT - G.GROUND_Y);

    ctx.strokeStyle = COLORS.groundLine;
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(G.GOAL_WIDTH, G.GROUND_Y);
    ctx.lineTo(G.WIDTH - G.GOAL_WIDTH, G.GROUND_Y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(G.WIDTH / 2, G.GROUND_Y);
    ctx.lineTo(G.WIDTH / 2, G.GROUND_Y - 200);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!game) return;

    const drawGoal = (isLeft) => {
      const gx = isLeft ? 0 : G.WIDTH - G.GOAL_WIDTH;
      const postX = isLeft ? G.GOAL_WIDTH : G.WIDTH - G.GOAL_WIDTH;

      ctx.fillStyle = COLORS.goalNet;
      ctx.fillRect(gx, goalTop, G.GOAL_WIDTH, G.GOAL_HEIGHT);

      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      for (let nx = gx + 10; nx < gx + G.GOAL_WIDTH; nx += 10) {
        ctx.beginPath(); ctx.moveTo(nx, goalTop); ctx.lineTo(nx, G.GROUND_Y); ctx.stroke();
      }
      for (let ny = goalTop + 10; ny < G.GROUND_Y; ny += 10) {
        ctx.beginPath(); ctx.moveTo(gx, ny); ctx.lineTo(gx + G.GOAL_WIDTH, ny); ctx.stroke();
      }

      ctx.fillStyle = COLORS.goalPost;
      ctx.shadowColor = "rgba(255,255,255,0.3)";
      ctx.shadowBlur = 4;
      ctx.fillRect(postX - G.GOAL_POST_W / 2, goalTop, G.GOAL_POST_W, G.GOAL_HEIGHT);
      if (isLeft) {
        ctx.fillRect(0, goalTop - G.GOAL_POST_W / 2, G.GOAL_WIDTH + G.GOAL_POST_W / 2, G.GOAL_POST_W);
      } else {
        ctx.fillRect(G.WIDTH - G.GOAL_WIDTH - G.GOAL_POST_W / 2, goalTop - G.GOAL_POST_W / 2, G.GOAL_WIDTH + G.GOAL_POST_W / 2, G.GOAL_POST_W);
      }
      ctx.shadowBlur = 0;
    };

    drawGoal(true);
    drawGoal(false);

    const drawSlime = (s, country) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, Math.PI, 0, false);
      ctx.closePath();
      ctx.clip();

      // Base gradient
      const grad = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
      grad.addColorStop(0, country.highlight);
      grad.addColorStop(1, country.primary);
      ctx.fillStyle = grad;
      ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);

      // Checkerboard pattern overlay (angled)
      if (country.pattern === "checkerboard") {
        const size = 18;
        const angle = -0.15;
        ctx.save();
        ctx.translate(s.x, s.y - s.r / 2);
        ctx.rotate(angle);
        const startX = -s.r - size * 2;
        const startY = -s.r - size * 2;
        const cols = Math.ceil((s.r * 2 + size * 4) / size);
        const rows = Math.ceil((s.r * 2 + size * 4) / size);
        ctx.fillStyle = country.patternColor2 || "#cc0000";
        ctx.globalAlpha = 0.85;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            if ((row + col) % 2 === 0) {
              ctx.fillRect(startX + col * size, startY + row * size, size, size);
            }
          }
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
        const sheen = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheen.addColorStop(0, country.highlight + "55");
        sheen.addColorStop(1, "transparent");
        ctx.fillStyle = sheen;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Wavy stripes pattern overlay
      if (country.pattern === "wavy_stripes") {
        const stripeH = 7;
        const colors = [country.patternColor2, country.patternColor3];
        const startY = s.y - s.r;
        const numStripes = Math.ceil(s.r / stripeH);
        for (let i = 0; i < numStripes; i++) {
          const y = startY + i * stripeH;
          ctx.fillStyle = colors[i % 2];
          ctx.globalAlpha = 0.75;
          ctx.beginPath();
          ctx.moveTo(s.x - s.r, y);
          for (let px = s.x - s.r; px <= s.x + s.r; px += 2) {
            const wave = Math.sin(-(px - s.x) * 0.08 + i * 0.6) * 3;
            ctx.lineTo(px, y + wave);
          }
          for (let px = s.x + s.r; px >= s.x - s.r; px -= 2) {
            const wave = Math.sin(-(px - s.x) * 0.08 + i * 0.6) * 3;
            ctx.lineTo(px, y + stripeH + wave);
          }
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1.0;
        const sheen2 = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheen2.addColorStop(0, country.highlight + "44");
        sheen2.addColorStop(1, "transparent");
        ctx.fillStyle = sheen2;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Vertical stripes pattern overlay (angled)
      if (country.pattern === "vertical_stripes") {
        const stripeW = 18;
        const angle = -0.15;
        ctx.save();
        ctx.translate(s.x, s.y - s.r / 2);
        ctx.rotate(angle);
        const startX = -s.r - 20;
        const numStripes = Math.ceil((s.r * 2 + 40) / stripeW);
        for (let i = 0; i < numStripes; i++) {
          if (i % 2 === 0) {
            const sx = startX + i * stripeW;
            // Dark edges
            ctx.fillStyle = "rgba(0,0,0,0.25)";
            ctx.globalAlpha = 1;
            ctx.fillRect(sx - 1, -s.r, 2, s.r * 2);
            ctx.fillRect(sx + stripeW - 1, -s.r, 2, s.r * 2);
            ctx.fillStyle = country.patternColor2;
            ctx.globalAlpha = country.patternAlpha || 0.75;
            ctx.fillRect(sx, -s.r, stripeW, s.r * 2);
          }
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
        const sheen3 = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheen3.addColorStop(0, country.highlight + "44");
        sheen3.addColorStop(1, "transparent");
        ctx.fillStyle = sheen3;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Diagonal stripes pattern (e.g. Germany flag colors)
      if (country.pattern === "diagonal_stripes") {
        const colors = country.patternColors || ["#000", "#f00", "#ff0"];
        const stripeW = 8;
        const angle = 0.35;
        ctx.save();
        ctx.translate(s.x, s.y - s.r / 2);
        ctx.rotate(angle);
        const totalW = stripeW * colors.length;
        const backOffset = s.isP1 ? -10 : 10;
        const startX = -totalW / 2 + backOffset;
        for (let c = 0; c < colors.length; c++) {
          ctx.fillStyle = colors[c];
          ctx.globalAlpha = 0.9;
          ctx.fillRect(startX + c * stripeW, -s.r, stripeW, s.r * 2);
        }
        ctx.globalAlpha = 1.0;
        ctx.restore();
        const sheen4 = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheen4.addColorStop(0, country.highlight + "55");
        sheen4.addColorStop(1, "transparent");
        ctx.fillStyle = sheen4;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Concentric circles (Mexico)
      if (country.pattern === "concentric_circles") {
        const cx = s.x - 10, cy = s.y - s.r * 0.35;
        const radii = [38, 26, 14];
        ctx.globalAlpha = 0.6;
        radii.forEach(r => {
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = country.patternColor2;
          ctx.lineWidth = 5;
          ctx.stroke();
        });
        ctx.globalAlpha = 1.0;
        const sheenC = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheenC.addColorStop(0, country.highlight + "55");
        sheenC.addColorStop(1, "transparent");
        ctx.fillStyle = sheenC;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Tiger stripes (South Korea)
      if (country.pattern === "tiger_stripes") {
        const angle = -0.2;
        ctx.save();
        ctx.translate(s.x, s.y - s.r / 2);
        ctx.rotate(angle);
        ctx.fillStyle = country.patternColor2;
        ctx.globalAlpha = 0.7;
        const stripes = [-30, -14, 2, 18, 34];
        stripes.forEach(sx => {
          ctx.beginPath();
          ctx.moveTo(sx, -s.r);
          ctx.lineTo(sx + 6, -s.r);
          ctx.lineTo(sx + 10, -s.r * 0.3);
          ctx.lineTo(sx + 4, -s.r * 0.1);
          ctx.lineTo(sx + 9, s.r * 0.3);
          ctx.lineTo(sx + 5, s.r * 0.5);
          ctx.lineTo(sx + 8, s.r);
          ctx.lineTo(sx + 2, s.r);
          ctx.lineTo(sx - 1, s.r * 0.5);
          ctx.lineTo(sx + 3, s.r * 0.3);
          ctx.lineTo(sx - 2, -s.r * 0.1);
          ctx.lineTo(sx + 2, -s.r * 0.3);
          ctx.closePath();
          ctx.fill();
        });
        ctx.globalAlpha = 1.0;
        ctx.restore();
        const sheenT = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheenT.addColorStop(0, country.highlight + "44");
        sheenT.addColorStop(1, "transparent");
        ctx.fillStyle = sheenT;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Diagonal split (Canada)
      if (country.pattern === "diagonal_split") {
        const angle = -0.15;
        ctx.save();
        ctx.translate(s.x, s.y - s.r / 2);
        ctx.rotate(angle);
        ctx.fillStyle = country.patternColor2;
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.moveTo(0, -s.r * 1.5);
        ctx.lineTo(-s.r * 1.5, -s.r * 1.5);
        ctx.lineTo(-s.r * 1.5, s.r * 1.5);
        ctx.lineTo(0, s.r * 1.5);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1.0;
        ctx.restore();
        const sheenD = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheenD.addColorStop(0, country.highlight + "44");
        sheenD.addColorStop(1, "transparent");
        ctx.fillStyle = sheenD;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Zigzag (Qatar)
      if (country.pattern === "zigzag") {
        const angle = -0.15;
        ctx.save();
        ctx.translate(s.x, s.y - s.r / 2);
        ctx.rotate(angle);
        ctx.fillStyle = country.patternColor2;
        ctx.globalAlpha = 0.65;
        const zigW = 12, zigH = 10;
        ctx.beginPath();
        ctx.moveTo(-zigW, -s.r * 1.5);
        for (let y = -s.r * 1.5; y < s.r * 1.5; y += zigH) {
          ctx.lineTo(zigW, y + zigH / 2);
          ctx.lineTo(-zigW, y + zigH);
        }
        ctx.lineTo(zigW + 8, s.r * 1.5);
        for (let y = s.r * 1.5; y > -s.r * 1.5; y -= zigH) {
          ctx.lineTo(-zigW + 8, y - zigH / 2);
          ctx.lineTo(zigW + 8, y - zigH);
        }
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1.0;
        ctx.restore();
        const sheenZ = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheenZ.addColorStop(0, country.highlight + "44");
        sheenZ.addColorStop(1, "transparent");
        ctx.fillStyle = sheenZ;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Leopard spots (Ivory Coast)
      if (country.pattern === "leopard_spots") {
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = country.patternColor2;
        const spots = [
          { x: -20, y: -30, r: 8 }, { x: 15, y: -25, r: 7 }, { x: -8, y: -12, r: 9 },
          { x: 22, y: -8, r: 6 }, { x: -28, y: -10, r: 7 }, { x: 5, y: -35, r: 6 },
          { x: 30, y: -22, r: 5 }, { x: -15, y: -42, r: 7 }, { x: 10, y: -45, r: 5 },
          { x: -32, y: -28, r: 6 }, { x: 0, y: -22, r: 5 }, { x: -22, y: -45, r: 5 },
        ];
        spots.forEach(sp => {
          // Outer ring
          ctx.beginPath();
          ctx.arc(s.x + sp.x, s.y + sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
          // Inner lighter cutout
          ctx.globalAlpha = 0.3;
          ctx.fillStyle = country.primary;
          ctx.beginPath();
          ctx.arc(s.x + sp.x, s.y + sp.y, sp.r * 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = country.patternColor2;
          ctx.globalAlpha = 0.55;
        });
        ctx.globalAlpha = 1.0;
        const sheenL = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheenL.addColorStop(0, country.highlight + "55");
        sheenL.addColorStop(1, "transparent");
        ctx.fillStyle = sheenL;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Thin stripes (Spain - 5 slim yellow lines)
      if (country.pattern === "thin_stripes") {
        const stripeW = 3;
        const angle = -0.12;
        ctx.save();
        ctx.translate(s.x, s.y - s.r / 2);
        ctx.rotate(angle);
        ctx.fillStyle = country.patternColor2;
        ctx.globalAlpha = 0.7;
        const positions = [-30, -18, -6, 6, 18];
        positions.forEach(sx => {
          ctx.fillRect(sx - 1, -s.r, 2, s.r * 2);
        });
        ctx.globalAlpha = 1.0;
        ctx.restore();
        const sheenS = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheenS.addColorStop(0, country.highlight + "44");
        sheenS.addColorStop(1, "transparent");
        ctx.fillStyle = sheenS;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      // Cross pattern (Norway)
      if (country.pattern === "cross") {
        const angle = -0.2;
        ctx.save();
        ctx.translate(s.x, s.y - s.r / 2);
        ctx.rotate(angle);
        const hW = 10, vW = 10;
        const outlineW = 2;
        // White outline
        ctx.fillStyle = country.patternColor3 || "#ffffff";
        ctx.globalAlpha = 0.85;
        ctx.fillRect(-s.r * 1.5, -(hW / 2 + outlineW), s.r * 3, hW + outlineW * 2);
        ctx.fillRect(-(vW / 2 + outlineW) - 8, -s.r * 1.5, vW + outlineW * 2, s.r * 3);
        // Blue cross
        ctx.fillStyle = country.patternColor2;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(-s.r * 1.5, -hW / 2, s.r * 3, hW);
        ctx.fillRect(-vW / 2 - 8, -s.r * 1.5, vW, s.r * 3);
        ctx.globalAlpha = 1.0;
        ctx.restore();
        const sheenN = ctx.createRadialGradient(s.x - 8, s.y - 18, 4, s.x, s.y, s.r);
        sheenN.addColorStop(0, country.highlight + "44");
        sheenN.addColorStop(1, "transparent");
        ctx.fillStyle = sheenN;
        ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r);
      }

      ctx.restore();

      // Flag badge on back of body
      ctx.save();
      const badgeDir = s.isP1 ? -1 : 1;
      const bx = s.x + badgeDir * 14;
      const by = s.y - 14;
      ctx.translate(bx, by);
      ctx.rotate(badgeDir * -0.3);
      ctx.font = `18px ${FLAG_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.7)";
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 1;
      ctx.shadowOffsetY = 1;
      if (country.flag) ctx.fillText(country.flag, 0, 0);
      ctx.shadowColor = "transparent";
      ctx.restore();

      const eyeDir = s.isP1 ? 1 : -1;
      const ex = s.x + eyeDir * 14, ey = s.y - 22;
      ctx.shadowColor = "rgba(0,0,0,0.7)";
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 1;
      ctx.shadowOffsetY = 1;
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(ex, ey, 7, 0, Math.PI * 2); ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      if (game.ball) {
        const dx = game.ball.x - ex, dy = game.ball.y - ey;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        ctx.fillStyle = "#111";
        ctx.beginPath(); ctx.arc(ex + (dx / d) * 3, ey + (dy / d) * 3, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    };

    drawSlime(game.p1, c1);
    drawSlime(game.p2, c2);

    // Ball
    const b = game.ball;
    ctx.save();
    // Track ball rotation based on horizontal velocity
    if (!b._rot) b._rot = 0;
    b._rot += (b.vx || 0) * 0.06;
    const bg = ctx.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, b.r);
    bg.addColorStop(0, "#fff"); bg.addColorStop(1, "#ccc");
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    // Pentagon pattern
    ctx.save();
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(b.x, b.y);
    ctx.rotate(b._rot);
    ctx.fillStyle = "rgba(60,60,60,0.2)";
    const pentR = b.r * 0.42;
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2 - Math.PI / 2;
      const pcx = Math.cos(pa) * b.r * 0.62;
      const pcy = Math.sin(pa) * b.r * 0.62;
      ctx.beginPath();
      for (let v = 0; v < 5; v++) {
        const va = (v / 5) * Math.PI * 2 - Math.PI / 2;
        const vx = pcx + Math.cos(va) * pentR;
        const vy = pcy + Math.sin(va) * pentR;
        v === 0 ? ctx.moveTo(vx, vy) : ctx.lineTo(vx, vy);
      }
      ctx.closePath(); ctx.fill();
    }
    // Center pentagon
    ctx.beginPath();
    for (let v = 0; v < 5; v++) {
      const va = (v / 5) * Math.PI * 2 - Math.PI / 2;
      const vx = Math.cos(va) * pentR;
      const vy = Math.sin(va) * pentR;
      v === 0 ? ctx.moveTo(vx, vy) : ctx.lineTo(vx, vy);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "#999"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
    const sf = 1 - (G.GROUND_Y - b.y) / G.GROUND_Y;
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath(); ctx.ellipse(b.x, G.GROUND_Y + 2, b.r * (0.4 + sf * 0.5), 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // HUD - flags + scores
    ctx.font = "bold 44px Oswald, sans-serif";
    ctx.textAlign = "center";

    // P1 side
    ctx.fillStyle = scoreColor(c1);
    ctx.fillText(game.scores.p1, G.WIDTH / 2 - 55, 48);
    ctx.fillStyle = COLORS.dimText;
    ctx.font = "bold 30px Oswald, sans-serif";
    ctx.fillText("–", G.WIDTH / 2, 46);
    // P2 side
    ctx.font = "bold 44px Oswald, sans-serif";
    ctx.fillStyle = scoreColor(c2);
    ctx.fillText(game.scores.p2, G.WIDTH / 2 + 55, 48);

    // Flag + country labels
    // flags as tall as the score digits
    drawMark(ctx, c1, G.WIDTH / 2 - 125, 32, 40);
    drawMark(ctx, c2, G.WIDTH / 2 + 125, 32, 40);

    ctx.fillStyle = COLORS.dimText;
    // Long names (e.g. Northern Mariana Islands) shrink to fit under their score
    [[c1, G.WIDTH / 2 - 55], [c2, G.WIDTH / 2 + 55]].forEach(([c, x]) => {
      const label = c.name.toUpperCase();
      let size = 11;
      ctx.font = `${size}px Oswald, sans-serif`;
      while (size > 7 && ctx.measureText(label).width > 100) { size -= 0.5; ctx.font = `${size}px Oswald, sans-serif`; }
      ctx.fillText(label, x, 64);
    });

    // Goal celebration overlay
    const celeb = goalCelebRef.current;
    if (celeb && celeb.timer > 0) {
      const progress = celeb.timer / 90;
      // Fade in fast, fade out at end
      const alpha = celeb.timer < 15 ? celeb.timer / 15 : Math.min(1, (90 - celeb.timer) / 8 + 0.3);
      // Scale pop effect
      const scale = celeb.timer > 75 ? 0.8 + ((90 - celeb.timer) / 15) * 0.2 : 1;

      ctx.save();
      ctx.globalAlpha = alpha * 0.7;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, G.HEIGHT * 0.28, G.WIDTH, G.HEIGHT * 0.38);
      ctx.globalAlpha = alpha;

      ctx.translate(G.WIDTH / 2, G.HEIGHT / 2 - 15);
      ctx.scale(scale, scale);

      // "GOAL!" text
      ctx.font = "bold 56px Oswald, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("GOAL!", 0, -15);

      // Country name + flag
      ctx.font = 'bold 22px "Twemoji Country Flags", Oswald, sans-serif';
      ctx.fillStyle = scoreColor(celeb.country);
      ctx.fillText(`${celeb.country.flag ? celeb.country.flag + "  " : ""}${celeb.country.name.toUpperCase()}`, 0, 18);

      ctx.restore();
    }

    // Pause overlay
    if (pausedRef.current) {
      ctx.save();
      ctx.font = "bold 48px Oswald, sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.lineWidth = 4;
      ctx.strokeText("PAUSED", G.WIDTH / 2, G.HEIGHT / 2 - 10);
      ctx.fillStyle = COLORS.score;
      ctx.fillText("PAUSED", G.WIDTH / 2, G.HEIGHT / 2 - 10);
      ctx.font = "16px Oswald, sans-serif";
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.lineWidth = 3;
      ctx.strokeText("Press SPACE to resume", G.WIDTH / 2, G.HEIGHT / 2 + 25);
      ctx.fillStyle = COLORS.dimText;
      ctx.fillText("Press SPACE to resume", G.WIDTH / 2, G.HEIGHT / 2 + 25);
      ctx.restore();
    }

    // End screen shake
    ctx.restore();
  }, [goalTop]);

  // Game loop
  useEffect(() => {
    if (gameState !== "playing" && gameState !== "scored" && gameState !== "countdown") return;
    const loop = () => {
      if (gameState === "countdown" || gameStateRef.current === "countdown") {
        countdownRef.current--;
        if (countdownRef.current <= 0) {
          setGameState("playing");
        }
        draw();
        // Draw countdown number overlay
        const ctx = canvasRef.current?.getContext("2d");
        if (ctx) {
          const t = countdownRef.current;
          let label, labelColor;
          if (t > 150) { label = "3"; labelColor = COLORS.text; }
          else if (t > 90) { label = "2"; labelColor = COLORS.text; }
          else if (t > 30) { label = "1"; labelColor = COLORS.text; }
          else { label = "GO!"; labelColor = COLORS.score; }

          // Pop-in animation within each phase
          const phase = t > 150 ? (t - 150) : t > 90 ? (t - 90) : t > 30 ? (t - 30) : t;
          const phaseLen = t > 30 ? 60 : 30;
          const prog = 1 - phase / phaseLen;
          const scale = 1 + (1 - prog) * 0.3;

          ctx.save();
          ctx.translate(G.WIDTH / 2, G.HEIGHT / 2 - 20);
          ctx.scale(scale, scale);
          ctx.font = "bold 80px Oswald, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.strokeStyle = "rgba(0,0,0,0.6)";
          ctx.lineWidth = 5;
          ctx.strokeText(label, 0, 0);
          ctx.fillStyle = labelColor;
          ctx.fillText(label, 0, 0);
          ctx.restore();
        }
      } else {
        update();
        draw();
      }
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animRef.current);
  }, [gameState, update, draw]);

  // Movement keys
  useEffect(() => {
    const down = (e) => {
      if (e.target && e.target.tagName === "INPUT") return;   // typing in the team search
      const key = e.key.toLowerCase();
      keysRef.current[key] = true;
      if (key === "a") lastDirRef.current = "left";
      if (key === "d") lastDirRef.current = "right";
      if (key === "arrowleft") { lastDirRef2.current = "left"; if (gameModeRef.current === "1p") lastDirRef.current = "left"; }
      if (key === "arrowright") { lastDirRef2.current = "right"; if (gameModeRef.current === "1p") lastDirRef.current = "right"; }
      if (["arrowup","arrowdown","arrowleft","arrowright","w","a","s","d"," "].includes(key)) e.preventDefault();
      // Pause toggle on space (during gameplay, not countdown)
      if (key === " ") {
        if (gameStateRef.current === "playing" || gameStateRef.current === "scored") {
          pausedRef.current = !pausedRef.current;
          setPaused(pausedRef.current);
        }
      }
    };
    const up = (e) => { keysRef.current[e.key.toLowerCase()] = false; };
    const blur = () => { keysRef.current = {}; lastDirRef.current = null; lastDirRef2.current = null; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);

  // Game start key
  gameStateRef.current = gameState;
  gameModeRef.current = gameMode;
  useEffect(() => {
    const down = (e) => {
      if (e.target && e.target.tagName === "INPUT") return;   // typing in the team search
      if ((gameStateRef.current === "menu" || gameStateRef.current === "gameover") && (e.key === " " || e.key === "Enter")) {
        pausedRef.current = false; setPaused(false); goalCelebRef.current = null;
        initGame(); countdownRef.current = 210; setGameState("countdown");
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [initGame]);

  // Mobile detect
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768 || "ontouchstart" in window);
    check(); window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Canvas scale - fit width AND height (important for landscape)
  useEffect(() => {
    const resize = () => {
      setIsLandscape(window.innerWidth > window.innerHeight);
      setFsScale(Math.min(window.innerWidth / G.WIDTH, (window.innerHeight - FS_BAR) / G.HEIGHT));
      if (containerRef.current) {
        const maxW = (containerRef.current.offsetWidth - 16) / G.WIDTH;
        const maxH = (window.innerHeight - 180) / G.HEIGHT;
        setCanvasScale(Math.min(1, maxW, maxH));
      }
    };
    resize(); window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  // Windows: redraw the start screen once the flag font (see index.html) has loaded
  const [flagFontReady, setFlagFontReady] = useState(0);
  useEffect(() => {
    if (document.fonts?.load) document.fonts.load(`20px ${FLAG_FONT}`, "\u{1F1FA}\u{1F1F8}").then(() => setFlagFontReady(n => n + 1)).catch(() => {});
  }, []);

  // Draw menu/gameover overlays
  useEffect(() => {
    const c1 = p1CountryRef.current;
    const c2 = p2CountryRef.current;
    if (gameState === "menu") {
      initGame(); draw();
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "rgba(10, 14, 23, 0.88)";
      ctx.fillRect(0, 0, G.WIDTH, G.HEIGHT);
      ctx.font = "bold 46px Oswald, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = COLORS.score;
      ctx.fillText("SLIME ⚽ SOCCER", G.WIDTH / 2, 130);
      ctx.font = "18px Oswald, sans-serif";
      ctx.fillStyle = COLORS.text;
      ctx.fillText("First to 7 wins!", G.WIDTH / 2, 195);
      // Matchup display
      drawMark(ctx, c1, G.WIDTH / 2 - 42, 236, 28);
      drawMark(ctx, c2, G.WIDTH / 2 + 42, 236, 28);
      ctx.font = "18px Oswald, sans-serif";
      ctx.fillText("vs", G.WIDTH / 2, 243);
      ctx.font = "16px Oswald, sans-serif";
      ctx.fillStyle = COLORS.dimText;
      ctx.fillText(`${c1.name}  vs  ${c2.name}`, G.WIDTH / 2, 272);
      ctx.font = "14px Oswald, sans-serif";
      ctx.fillStyle = COLORS.dimText;
      ctx.fillText(isMobile ? "Use on-screen controls to play" : gameModeRef.current === "2p"
        ? "P1: A/D + W  •  P2: ←/→ + ↑  •  SPACE pause"
        : gameModeRef.current === "sim" ? "SPACE to start  •  Sit back and watch!"
        : "A/D or ←/→  to move  •  W or ↑  to jump  •  SPACE  to pause", G.WIDTH / 2, 310);
      ctx.font = "14px Oswald, sans-serif";
      const modeColors = { "1p": "#5a9ee0", "2p": "#4dc47a", "sim": "#e0a05a" };
      const modeLabels = { "1p": "🤖 VS CPU", "2p": "👥 2 PLAYER", "sim": "📺 MATCH SIMULATOR" };
      ctx.fillStyle = modeColors[gameModeRef.current] || "#5a9ee0";
      ctx.fillText(modeLabels[gameModeRef.current] || "🤖 VS CPU", G.WIDTH / 2, 340);

      // Show record on menu
      if (gameModeRef.current === "1p" && (stats.wins > 0 || stats.losses > 0)) {
        ctx.font = "12px Oswald, sans-serif";
        ctx.fillStyle = COLORS.dimText;
        const gd = stats.goalsFor - stats.goalsAgainst;
        ctx.fillText(`Your record: ${stats.wins}W–${stats.losses}L  •  GD: ${gd >= 0 ? "+" : ""}${gd}  •  🔥 Streak: ${stats.currentStreak}`, G.WIDTH / 2, 360);
      }

      ctx.font = "bold 20px Oswald, sans-serif";
      ctx.fillStyle = COLORS.score;
      ctx.fillText("▶  PRESS SPACE TO START", G.WIDTH / 2, (stats.wins > 0 || stats.losses > 0) && gameModeRef.current === "1p" ? 395 : 370);
    }
    if (gameState === "gameover") {
      draw();
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "rgba(10, 14, 23, 0.88)";
      ctx.fillRect(0, 0, G.WIDTH, G.HEIGHT);
      const wc = winner === "p1" ? c1 : c2;
      ctx.textAlign = "center";
      drawMark(ctx, wc, G.WIDTH / 2, 128, 36);
      ctx.font = "bold 42px Oswald, sans-serif";
      ctx.fillStyle = wc.primary;
      ctx.fillText(`${wc.name.toUpperCase()} WINS!`, G.WIDTH / 2, 190);
      ctx.font = "bold 34px Oswald, sans-serif";
      ctx.fillStyle = COLORS.text;
      ctx.fillText(`${gameRef.current.scores.p1} – ${gameRef.current.scores.p2}`, G.WIDTH / 2, 235);

      // Show stats on gameover (1P only)
      if (gameModeRef.current === "1p") {
        ctx.font = "13px Oswald, sans-serif";
        ctx.fillStyle = COLORS.dimText;
        const gd = stats.goalsFor - stats.goalsAgainst;
        const gdStr = gd >= 0 ? `+${gd}` : `${gd}`;
        ctx.fillText(`${stats.wins}W – ${stats.losses}L  •  GD: ${gdStr}  •  🧤 ${stats.cleanSheets}  •  🔥 Best streak: ${stats.longestStreak}`, G.WIDTH / 2, 275);
      }

      ctx.font = "bold 18px Oswald, sans-serif";
      ctx.fillStyle = COLORS.score;
      ctx.fillText("PRESS SPACE TO PLAY AGAIN", G.WIDTH / 2, 310);
    }
  }, [gameState, draw, initGame, winner, isMobile, p1Country, p2Country, gameMode, stats, flagFontReady]);

  const startGame = () => {
    if (gameState === "menu" || gameState === "gameover") {
      pausedRef.current = false;
      setPaused(false);
      goalCelebRef.current = null;
      initGame();
      countdownRef.current = 210; // 3.5 seconds: 3, 2, 1, GO!
      setGameState("countdown");
      // Track play in Supabase (not for sim mode)
      if (gameMode !== "sim") {
        import("./supabase.jsx").then(({ recordPlay }) => {
          recordPlay("slime-soccer");
        }).catch(() => {});
      }
    }
  };

  const [teamType, setTeamType] = useState("countries");   // play as countries or plain colours
  const teams = teamType === "colors" ? COLOR_TEAMS : COUNTRIES;
  const switchTeamType = (type) => {
    if (type === teamType) return;
    const list = type === "colors" ? COLOR_TEAMS : COUNTRIES;
    const i = Math.floor(Math.random() * list.length);
    let j; do { j = Math.floor(Math.random() * list.length); } while (j === i);
    setTeamType(type); setP1Country(list[i]); setP2Country(list[j]);
    initGame(); setGameState("menu");
  };
  const teamToggle = (
    <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
      <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", border: `1px solid ${COLORS.groundLine}44` }}>
        {[["countries", "🌍 COUNTRIES"], ["colors", "🎨 COLORS"]].map(([k, label]) => (
          <button key={k} onClick={() => switchTeamType(k)} style={{
            background: teamType === k ? COLORS.score + "22" : "transparent", border: "none",
            borderRight: k === "countries" ? `1px solid ${COLORS.groundLine}33` : "none",
            padding: "7px 16px", cursor: "pointer", color: teamType === k ? COLORS.score : COLORS.dimText,
            fontFamily: "Oswald, sans-serif", fontSize: 11, fontWeight: 700, letterSpacing: 2, outline: "none",
          }}>{label}</button>
        ))}
      </div>
    </div>
  );

  const selectStyle = {
    background: COLORS.ground,
    color: COLORS.text,
    border: `1px solid ${COLORS.groundLine}55`,
    borderRadius: 6,
    padding: "6px 10px",
    fontFamily: "Oswald, sans-serif",
    fontSize: 14,
    cursor: "pointer",
    outline: "none",
    minWidth: 140,
  };

  const mbtn = {
    width: 80, height: 80, borderRadius: 14,
    border: `2px solid ${COLORS.groundLine}`, background: COLORS.ground,
    color: COLORS.text, fontSize: 24, fontFamily: "Oswald, sans-serif",
    cursor: "pointer", display: "flex", alignItems: "center",
    justifyContent: "center", touchAction: "none",
  };

  const startOrPrompt = () => startGame();

  // Sideways phone during a match: the field fills the screen and the buttons sit on top of it.
  const fullScreen = isMobile && isLandscape && ["countdown", "playing", "scored", "gameover"].includes(gameState);
  const ghost = { ...{
    width: 72, height: 72, borderRadius: 36,
    border: "2px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.08)",
    color: "rgba(255,255,255,0.85)", fontSize: 24, fontFamily: "Oswald, sans-serif",
    display: "flex", alignItems: "center", justifyContent: "center", touchAction: "none",
    userSelect: "none", WebkitUserSelect: "none", pointerEvents: "auto",
  } };

  const controlsRef = useRef(null);
  const controlsRef2 = useRef(null);

  const getActionFromPoint = useCallback((x, y) => {
    const el = document.elementFromPoint(x, y);
    return el?.dataset?.action || el?.parentElement?.dataset?.action || null;
  }, []);

  const makeTouchHandler = useCallback((mRef, suffix) => {
    const recalc = (touches) => {
      let left = false, right = false, jump = false;
      for (const t of touches) {
        const action = getActionFromPoint(t.clientX, t.clientY);
        if (action === "left" + suffix) left = true;
        if (action === "right" + suffix) right = true;
        if (action === "jump" + suffix) jump = true;
      }
      mRef.current.left = left;
      mRef.current.right = right;
      mRef.current.jump = jump;
    };
    return recalc;
  }, [getActionFromPoint]);

  const recalcP1 = useCallback(makeTouchHandler(mobileRef, ""), [makeTouchHandler]);
  const recalcP2 = useCallback(makeTouchHandler(mobileRef2, "2"), [makeTouchHandler]);

  useEffect(() => {
    const setupTouch = (container, recalc) => {
      if (!container) return () => {};
      const onTouch = (e) => {
        const target = e.target;
        if (target?.dataset?.action === "pause" || target?.parentElement?.dataset?.action === "pause") return;
        e.preventDefault();
        recalc(e.touches);
      };
      const onTouchEnd = (e) => {
        const target = e.target;
        if (target?.dataset?.action === "pause" || target?.parentElement?.dataset?.action === "pause") return;
        e.preventDefault();
        recalc(e.touches);
      };
      container.addEventListener("touchstart", onTouch, { passive: false });
      container.addEventListener("touchmove", onTouch, { passive: false });
      container.addEventListener("touchend", onTouchEnd, { passive: false });
      container.addEventListener("touchcancel", onTouchEnd, { passive: false });
      return () => {
        container.removeEventListener("touchstart", onTouch);
        container.removeEventListener("touchmove", onTouch);
        container.removeEventListener("touchend", onTouchEnd);
        container.removeEventListener("touchcancel", onTouchEnd);
      };
    };
    const cleanup1 = setupTouch(controlsRef.current, recalcP1);
    const cleanup2 = setupTouch(controlsRef2.current, recalcP2);
    return () => { cleanup1(); cleanup2(); };
  }, [recalcP1, recalcP2, gameState, gameMode, fullScreen]);

  return (
    <div style={{ minHeight: "100vh", background: COLORS.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: "Oswald, sans-serif", padding: isMobile && isLandscape ? "4px 8px" : "16px 8px", paddingTop: isMobile && isLandscape ? 4 : 60 }}>
      <Helmet>
        <title>Slime Soccer – Play Free Online | Trivial Sports</title>
        <meta name="description" content="Play Slime Soccer free in your browser, on phone or desktop. Pick any of 249 countries or a club color and take on the CPU or a friend. No download, no sign-up." />
        <meta property="og:title" content="Slime Soccer – Play Free Online | Trivial Sports" />
        <meta property="og:description" content="Play Slime Soccer free in your browser, on phone or desktop. Pick any of 249 countries or a club color and take on the CPU or a friend. No download, no sign-up." />
        <meta property="og:url" content="https://trivialsports.com/games/slime-soccer" />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="https://trivialsports.com/slime-soccer-og.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <link rel="canonical" href="https://trivialsports.com/games/slime-soccer" />
        <script type="application/ld+json">{JSON.stringify({
          "@context": "https://schema.org", "@type": "VideoGame", name: "Slime Soccer",
          url: "https://trivialsports.com/games/slime-soccer", image: "https://trivialsports.com/slime-soccer-og.png",
          description: "Free browser remake of the classic Slime Soccer game. Play as any of 249 countries or a plain color against the CPU or a friend.",
          genre: ["Sports", "Arcade"], gamePlatform: ["Web browser", "Mobile", "Desktop"], playMode: ["SinglePlayer", "MultiPlayer"],
          applicationCategory: "Game", operatingSystem: "Any", isAccessibleForFree: true,
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          publisher: { "@type": "Organization", name: "Trivial Sports", url: "https://trivialsports.com" },
        })}</script>
        <link rel="canonical" href="https://trivialsports.com/games/slime-soccer" />
      </Helmet>
      <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;700&display=swap" rel="stylesheet" />
      {!(isMobile && isLandscape) && (
      <div style={{ textAlign: "center", marginBottom: 8, position: "relative", width: "100%", maxWidth: G.WIDTH + 16 }}>
        <div style={{ fontSize: 11, letterSpacing: 4, color: COLORS.dimText, textTransform: "uppercase", marginBottom: 2 }}>TrivialSports.com</div>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: COLORS.score, margin: 0, lineHeight: 1 }}>SLIME ⚽ SOCCER</h1>
      </div>
      )}

      {!(isMobile && isLandscape) && teamToggle}

      {/* Country selectors */}
      {!(isMobile && isLandscape) && !isMobile && (
      <div style={{
        display: "flex", justifyContent: "center", alignItems: "center", gap: 24,
        marginBottom: 10, flexWrap: "wrap",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: COLORS.dimText, fontSize: 12, letterSpacing: 1 }}>YOU</span>
          <CountryPicker value={p1Country} onChange={setP1Country} teams={teams} style={{ ...selectStyle, borderColor: p1Country.primary + "88" }} />
        </div>
        <button
          onClick={() => {
            const i = Math.floor(Math.random() * teams.length);
            let j; do { j = Math.floor(Math.random() * teams.length); } while (j === i);
            setP1Country(teams[i]);
            setP2Country(teams[j]);
            initGame();
            setGameState("menu");
          }}
          style={{
            background: "none", border: `1px solid ${COLORS.groundLine}55`, borderRadius: 6,
            color: COLORS.score, fontFamily: "Oswald, sans-serif", fontSize: 11,
            padding: "6px 10px", cursor: "pointer", letterSpacing: 1, lineHeight: 1.2,
            display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
          }}
          title="Random Match"
        >
          <span style={{ fontSize: 16 }}>🔀</span>
          <span>RANDOM</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <CountryPicker value={p2Country} onChange={setP2Country} teams={teams} style={{ ...selectStyle, borderColor: p2Country.primary + "88" }} />
          <span style={{ color: COLORS.dimText, fontSize: 12, letterSpacing: 1 }}>{gameMode === "2p" ? "P2" : "CPU"}</span>
        </div>
      </div>
      )}

      {/* Mobile country selectors - stacked */}
      {isMobile && !isLandscape && (
      <div style={{
        display: "flex", alignItems: "center", gap: 12,
        marginBottom: 10, width: "100%", maxWidth: 340, padding: "0 8px",
      }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ color: COLORS.dimText, fontSize: 11, letterSpacing: 1, width: 30, textAlign: "right" }}>YOU</span>
            <CountryPicker value={p1Country} onChange={setP1Country} teams={teams} style={{ ...selectStyle, borderColor: p1Country.primary + "88", flex: 1, minWidth: 0 }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ color: COLORS.dimText, fontSize: 11, letterSpacing: 1, width: 30, textAlign: "right" }}>CPU</span>
            <CountryPicker value={p2Country} onChange={setP2Country} teams={teams} style={{ ...selectStyle, borderColor: p2Country.primary + "88", flex: 1, minWidth: 0 }} />
          </div>
        </div>
        <button
          onClick={() => {
            const i = Math.floor(Math.random() * teams.length);
            let j; do { j = Math.floor(Math.random() * teams.length); } while (j === i);
            setP1Country(teams[i]);
            setP2Country(teams[j]);
            initGame();
            setGameState("menu");
          }}
          style={{
            background: "none", border: `1px solid ${COLORS.groundLine}55`, borderRadius: 6,
            color: COLORS.score, fontFamily: "Oswald, sans-serif", fontSize: 11,
            padding: "10px 12px", cursor: "pointer", letterSpacing: 1, lineHeight: 1.2,
            display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
          }}
          title="Random Match"
        >
          <span style={{ fontSize: 16 }}>🔀</span>
          <span>RANDOM</span>
        </button>
      </div>
      )}

      {/* Mode selector */}
      <div style={{ display: "flex", gap: 0, marginBottom: 8, borderRadius: 8, overflow: "hidden", border: `1px solid ${COLORS.groundLine}44` }}>
        {[
          { key: "1p", label: "🤖 VS CPU", color: "#5a9ee0" },
          ...(!isMobile ? [{ key: "2p", label: "👥 2 PLAYER", color: "#4dc47a" }] : []),
          { key: "sim", label: "📺 SIMULATE", color: "#e0a05a" },
        ].map(m => {
          const active = gameMode === m.key;
          return (
            <button key={m.key} onClick={() => setGameMode(m.key)} style={{
              background: active ? m.color + "22" : "transparent",
              border: "none", borderRight: `1px solid ${COLORS.groundLine}33`,
              padding: "7px 16px", cursor: "pointer",
              color: active ? m.color : COLORS.dimText,
              fontFamily: "Oswald, sans-serif", fontSize: 11, fontWeight: 700,
              letterSpacing: 2, transition: "all 0.15s ease", outline: "none",
            }}>{m.label}</button>
          );
        })}
      </div>

      <div ref={containerRef} style={{ width: "100%", maxWidth: G.WIDTH + 16, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={fullScreen
          ? { position: "fixed", inset: 0, zIndex: 2000, background: COLORS.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 0 }
          : { border: `2px solid ${COLORS.groundLine}33`, borderRadius: 8, overflow: "hidden", boxShadow: "0 0 40px rgba(212,168,67,0.1)", lineHeight: 0 }}>

          <canvas ref={canvasRef} width={G.WIDTH} height={G.HEIGHT}
            style={{ width: G.WIDTH * (fullScreen ? fsScale : canvasScale), height: G.HEIGHT * (fullScreen ? fsScale : canvasScale), display: "block" }}
            onClick={isMobile ? startOrPrompt : startGame} />

          {fullScreen && (
            /* Control bar under the field: move left, pause/menu in the middle, jump right */
            <div ref={controlsRef} style={{ height: FS_BAR, width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px", boxSizing: "border-box", touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}>
              <div style={{ display: "flex", gap: 12, visibility: gameState === "gameover" || gameMode === "sim" ? "hidden" : "visible" }}>
                <div data-action="left" style={{ ...ghost, width: 64, height: 60, borderRadius: 12 }}>◀</div>
                <div data-action="right" style={{ ...ghost, width: 64, height: 60, borderRadius: 12 }}>▶</div>
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                {gameState !== "gameover" && (
                  <button data-action="pause" onClick={() => { pausedRef.current = !pausedRef.current; setPaused(pausedRef.current); }}
                    style={{ ...ghost, width: 44, height: 44, borderRadius: 22, fontSize: 14 }}>{paused ? "▶" : "⏸"}</button>
                )}
                <button onClick={() => { pausedRef.current = false; setPaused(false); setGameState("menu"); }}
                  style={{ ...ghost, width: "auto", height: 44, borderRadius: 22, padding: "0 16px", fontSize: 12, letterSpacing: 1.5 }}>MENU</button>
              </div>
              <div data-action="jump" style={{ ...ghost, width: 120, height: 60, borderRadius: 12, fontSize: 18, letterSpacing: 1, visibility: gameState === "gameover" || gameMode === "sim" ? "hidden" : "visible" }}>JUMP</div>
            </div>
          )}
        </div>
        {isMobile && !fullScreen && (gameState === "playing" || gameState === "scored" || gameState === "countdown") && gameMode === "1p" && (
          <div ref={controlsRef} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: isLandscape ? "4px 8px" : "12px 8px", maxWidth: G.WIDTH, width: "100%", userSelect: "none", WebkitUserSelect: "none", touchAction: "none" }}>
            <div style={{ display: "flex", gap: 12 }}>
              <button data-action="left" style={mbtn}>◀</button>
              <button data-action="right" style={mbtn}>▶</button>
            </div>
            <button
              data-action="pause"
              onClick={() => { pausedRef.current = !pausedRef.current; setPaused(pausedRef.current); }}
              style={{ ...mbtn, width: 60, height: 60, fontSize: 16, border: `2px solid ${paused ? COLORS.score : COLORS.groundLine}` }}
            >{paused ? "▶" : "⏸"}</button>
            <button data-action="jump" style={{...mbtn,width:100,fontSize:22}}>JUMP</button>
          </div>
        )}
        {isMobile && !fullScreen && (gameState === "playing" || gameState === "scored" || gameState === "countdown") && gameMode === "2p" && (
          <div style={{ width: "100%", maxWidth: G.WIDTH, padding: isLandscape ? "4px 8px" : "8px 8px", userSelect: "none", WebkitUserSelect: "none" }}>
            {/* P1 controls */}
            <div ref={controlsRef} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, touchAction: "none" }}>
              <span style={{ color: p1Country.primary, fontSize: 10, fontFamily: "Oswald, sans-serif", fontWeight: 700, letterSpacing: 2, width: 24 }}>P1</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button data-action="left" style={{...mbtn, width: 70, height: 70, fontSize: 26}}>◀</button>
                <button data-action="right" style={{...mbtn, width: 70, height: 70, fontSize: 26}}>▶</button>
              </div>
              <button
                data-action="pause"
                onClick={() => { pausedRef.current = !pausedRef.current; setPaused(pausedRef.current); }}
                style={{ ...mbtn, width: 54, height: 54, fontSize: 14, border: `2px solid ${paused ? COLORS.score : COLORS.groundLine}` }}
              >{paused ? "▶" : "⏸"}</button>
              <button data-action="jump" style={{...mbtn, width: 90, height: 70, fontSize: 20}}>JUMP</button>
            </div>
            {/* P2 controls */}
            <div ref={controlsRef2} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", touchAction: "none" }}>
              <span style={{ color: p2Country.primary, fontSize: 10, fontFamily: "Oswald, sans-serif", fontWeight: 700, letterSpacing: 2, width: 24 }}>P2</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button data-action="left2" style={{...mbtn, width: 70, height: 70, fontSize: 26}}>◀</button>
                <button data-action="right2" style={{...mbtn, width: 70, height: 70, fontSize: 26}}>▶</button>
              </div>
              <div style={{ width: 44 }} />
              <button data-action="jump2" style={{...mbtn, width: 90, height: 70, fontSize: 20}}>JUMP</button>
            </div>
          </div>
        )}
        {isMobile && (gameState === "menu" || gameState === "gameover") && (<>
          <button onClick={startOrPrompt} style={{ marginTop: 16, padding: "14px 40px", fontSize: 20, fontWeight: 700, fontFamily: "Oswald, sans-serif", background: COLORS.score, color: COLORS.bg, border: "none", borderRadius: 8, cursor: "pointer", letterSpacing: 2 }}>
            {gameState === "menu" ? "START GAME" : "PLAY AGAIN"}
          </button>

        </>)}
      </div>
      <div style={{ marginTop: 14, color: COLORS.dimText, fontSize: 13, textAlign: "center", lineHeight: 1.6 }}>
        {!isMobile && (<>{gameMode === "2p" ? (
          <><span style={{ color: p1Country.primary }}>P1: A/D</span> + <span style={{ color: p1Country.primary }}>W</span> &nbsp;|&nbsp; <span style={{ color: p2Country.primary }}>P2: ←/→</span> + <span style={{ color: p2Country.primary }}>↑</span> &nbsp;|&nbsp; <span style={{ color: COLORS.dimText }}>SPACE</span> pause &nbsp;|&nbsp; First to {G.WINNING_SCORE}</>
        ) : gameMode === "sim" ? (
          <><span style={{ color: "#e0a05a" }}>📺 MATCH SIMULATOR</span> &nbsp;|&nbsp; <span style={{ color: COLORS.dimText }}>SPACE</span> pause &nbsp;|&nbsp; First to {G.WINNING_SCORE}</>
        ) : (
          <><span style={{ color: p1Country.primary }}>A/D or ←/→</span> move &nbsp;|&nbsp; <span style={{ color: p1Country.primary }}>W or ↑</span> jump &nbsp;|&nbsp; <span style={{ color: p1Country.primary }}>SPACE</span> pause &nbsp;|&nbsp; First to {G.WINNING_SCORE} wins</>
        )}</>)}
      </div>



      {/* Stats bar (1P only) */}
      {gameMode === "1p" && (stats.wins > 0 || stats.losses > 0) && (
        <div style={{
          marginTop: 10, padding: "10px 20px", borderRadius: 10,
          background: "#0a0a18", border: "1px solid #ffffff0a",
          display: "flex", alignItems: "center", justifyContent: "center",
          gap: 20, flexWrap: "wrap", maxWidth: G.WIDTH,
        }}>
          {[
            { label: "RECORD", value: `${stats.wins}W – ${stats.losses}L` },
            { label: "GOAL DIFF", value: `${stats.goalsFor - stats.goalsAgainst >= 0 ? "+" : ""}${stats.goalsFor - stats.goalsAgainst}` },
            { label: "CLEAN SHEETS", value: `🧤 ${stats.cleanSheets}` },
            { label: "WIN STREAK", value: `🔥 ${stats.currentStreak}` },
            { label: "BEST STREAK", value: `${stats.longestStreak}` },
          ].map(s => (
            <div key={s.label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: 9, fontWeight: 700, fontFamily: "Oswald, sans-serif", letterSpacing: 2, color: "#ffffff28", marginBottom: 2 }}>{s.label}</div>
              <div style={{ fontSize: 14, fontWeight: 700, fontFamily: "Oswald, sans-serif", color: COLORS.dimText }}>{s.value}</div>
            </div>
          ))}
          <button
            onClick={() => { if (window.confirm("Reset all stats?")) saveStats({ ...defaultStats }); }}
            style={{
              background: "none", border: "1px solid #ffffff10", borderRadius: 6,
              color: "#ffffff20", fontSize: 9, fontFamily: "Oswald, sans-serif",
              fontWeight: 700, letterSpacing: 1, padding: "4px 8px", cursor: "pointer",
            }}
          >RESET</button>
        </div>
      )}

      <section style={{ maxWidth: 640, margin: "28px auto 0", padding: "0 12px", color: COLORS.dimText, fontSize: 14, lineHeight: 1.7, fontFamily: "Oswald, sans-serif", letterSpacing: 0.3 }}>
        <h2 style={{ fontSize: 16, letterSpacing: 2, color: COLORS.text, margin: "0 0 6px" }}>PLAY SLIME SOCCER ONLINE</h2>
        <p style={{ margin: "0 0 10px" }}>
          A free remake of the classic Slime Soccer browser game. Two half-circle slimes, one ball, first to 7 goals wins.
          Play as any of 249 countries and territories, or pick a plain color to play out your own club matchups.
          It runs in your browser on phone or desktop, with no download or sign-up.
        </p>
        <p style={{ margin: 0 }}>
          <strong style={{ color: COLORS.text }}>How to play:</strong> on a computer, move with A/D or the arrow keys and jump with W or ↑.
          In 2 Player mode, player 1 uses A/D/W and player 2 uses the arrow keys. On a phone, use the buttons under the field.
          Simulate lets you sit back and watch two CPU teams play each other.
        </p>
      </section>
    </div>
  );
}
