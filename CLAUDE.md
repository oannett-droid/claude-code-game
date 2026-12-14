# CLAUDE.md – הנחיות לפרויקט

## על הפרויקט
משחק "שובר לבנים" בעברית, אתר סטטי ב-Firebase Hosting עם Firebase Auth (אנונימי) ו-Cloud Firestore לטבלת שיאים. דרישות מלאות: `PRD.md`.

## כללים
- **ללא build**: HTML/CSS/JS טהור עם ES Modules. אין npm dependencies בקוד האתר. Firebase SDK נטען מ-`https://www.gstatic.com/firebasejs/<version>/...`.
- כל קוד האתר בתיקייה `public/`.
- הממשק בעברית ו-RTL (`<html lang="he" dir="rtl">`). טקסט למשתמש בלשון פנייה ניטרלית או נקבה/זכר לסירוגין ("שחקו", "לחצו").
- ה-Canvas תמיד LTR מבחינה לוגית (קואורדינטות x משמאל לימין). ה-RTL חל רק על ה-HTML.
- **גודל הלוח משתנה:** משתמשים תמיד ב-`game.W` / `game.H` ולא במספרים קבועים. הגודל נבחר ב-`pickBoardSize()` ב-`main.js` (מחשב: גובה 720 ורוחב 480–960; טלפון: רוחב 480 וגובה 640–960) ומוחל ב-`Game.setBoardSize()` בתחילת כל שלב.
- ה-media query של המחשב (`(min-width: 900px) and (orientation: landscape)`) מופיע גם ב-`style.css` וגם ב-`main.js` (`desktopMQ`). כשמשנים אחד מהם, צריך לשנות גם את השני.
- **לבנים:** כל מצב של לבנה מצויר פעם אחת לקנבס במטמון (`sprite()` ב-`bricks.js`). אנימציות (ברק המתכת, ניצוץ הפצצה, נצנוץ ההפתעה) מצוירות מעליו בכל פריים ב-`drawBrick()`.
- **משטח קשת:** הגאומטריה ב-`Game.arc()`. ההתנגשות ב-`collidePaddle()` משקפת את הכדור סביב הנורמל לקשת. השיגור (`launchAngle()`) הוא לכיוון הנורמל בנקודה שבה הכדור יושב, בלי חץ.
- **בלי גלילה:** אף מסך לא גולל (`.fit` עם `overflow: hidden` בגובה 100dvh). כל תוכן חדש חייב להיכנס ב-360×640 וב-1280×720. ההוראות המלאות נמצאות בחלון `#help-modal` עם לשוניות.
- לא לאסוף שום מידע אישי מלבד הכינוי.
- `public/js/firebase-config.js` מכיל את ה-config הציבורי של Firebase. הוא אינו סוד.
- **אסור** להעלות למאגר מפתחות Service Account (קבצי JSON). הם נשמרים רק כסוד ב-GitHub (`FIREBASE_SERVICE_ACCOUNT`).
- כל שינוי במבנה מסמך ב-`scores` מחייב עדכון של `firestore.rules` ושל `PRD.md`.

## מבנה
| קובץ | תפקיד |
|---|---|
| `public/js/main.js` | נקודת כניסה, מסכים, חיבור בין המשחק ל-Firebase |
| `public/js/game.js` | לולאת משחק, פיזיקה, התנגשויות, ציור |
| `public/js/levels.js` | מפות השלבים (תווים) והגדרות קושי |
| `public/js/bricks.js` | סוגי לבנים וציור |
| `public/js/powerups.js` | הגדרות בונוסים/מלכודות |
| `public/js/input.js` | עכבר, מקלדת, מגע |
| `public/js/audio.js` | צלילים סינתטיים + השתקה |
| `public/js/firebase.js` | Auth, שמירה וטעינת שיאים |
| `firestore.rules` | כללי אבטחה |
| `.github/workflows/deploy.yml` | פריסה אוטומטית ל-`main` |

## הרצה מקומית
```bash
npx serve public
```
ואז לפתוח את http://localhost:3000. מצב דיבאג: `?debug=1` (מקש N מדלג שלב, מקש B מפיל בונוס אקראי, `window.__game` זמין בקונסול).

## בדיקת כללי אבטחה
דורש Java 21+.
```bash
npm install
npm run test:rules
```
הבדיקות ב-`tests/rules.test.mjs` רצות גם ב-GitHub Actions בכל push. כל שינוי ב-`firestore.rules` מחייב עדכון של הבדיקות.
`package.json` משמש רק לכלי פיתוח (בדיקות ופריסה). האתר עצמו לא תלוי ב-npm.

## פריסה
Push ל-`main` מפעיל את `.github/workflows/deploy.yml`: קודם בדיקות, ואז `firebase deploy --only hosting,firestore:rules` עם מפתח מהסוד `FIREBASE_SERVICE_ACCOUNT`.

## Commits
Commits קטנים ותיאוריים לפי שלבי עבודה.
