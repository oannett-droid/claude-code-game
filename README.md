# 🧱 שובר לבנים

משחק "שובר לבנים" (Breakout) בעברית, בסגנון רטרו פיקסלים. אפשר לשחק בו במחשב ובטלפון, והוא כולל טבלת שיאים משותפת ב-Firebase.

**לשחק:** https://claude-code-game-98e23.web.app

## מה יש במשחק
- 6 שלבים שהולכים ונעשים קשים, ו-3 חיים.
- 5 סוגי לבנים בעיצוב רטרו פיקסלים: רגילה, חזקה (נסדקת), משוריינת (הסדקים גדלים), מתכת מבריקה (לא נשברת) ונפיצה. בנוסף יש לבנות הפתעה מסומנות ב-"?" שמפילות קפסולות.
- משטח מעוגל (קשת): הכדור ניתז לפי השיפוע, וגם השיגור הוא לפי השיפוע בנקודה שבה הכדור יושב.
- בלי גלילה: כל מסך נכנס בדיוק בחלון, במחשב ובטלפון.
- פריסה מותאמת: במחשב הלוח ממלא את המסך, עם עמודות צד לנתונים ולטבלת השיאים. בטלפון יש תצוגה לאורך שממלאת את המסך.
- 7 בונוסים: מגנט, מרבה כדורים, משטח רחב, כדור איטי, חיים נוספים, כדור אש ולייזר.
- 2 מלכודות: משטח מתכווץ וכדור מהיר. לבונוסים הזמניים יש שעון שסופר לאחור.
- שליטה בעכבר או במקלדת, או בגרירת אצבע בטלפון.
- צלילים בסגנון 8-bit שנוצרים בקוד, עם כפתור השתקה.
- כינוי והתחברות אנונימית (Firebase Auth), ושמירת התוצאה ב-Cloud Firestore. טבלת השיאים מציגה את 10 הטובים.
- לא נשמר שום מידע אישי מלבד הכינוי.

פירוט מלא: [PRD.md](PRD.md). הנחיות לפיתוח: [CLAUDE.md](CLAUDE.md).

## מבנה הפרויקט
```
public/              ← האתר (HTML, CSS, JS, בלי build)
  index.html
  css/style.css
  js/                ← game, levels, bricks, powerups, input, audio, firebase, main
firestore.rules      ← כללי האבטחה של מסד הנתונים
tests/               ← בדיקות לכללי האבטחה
firebase.json        ← הגדרות Firebase Hosting ו-Firestore
.github/workflows/   ← בדיקות והעלאה אוטומטית
```

## הרצה מקומית
```bash
npx serve public
```
ואז פותחים את http://localhost:3000. עם `?debug=1` בסוף הכתובת, מקש N מדלג שלב ומקש B מפיל בונוס.

## בדיקת כללי האבטחה
צריך Node.js ו-Java 21 ומעלה:
```bash
npm install
npm run test:rules
```

## כללי האבטחה (Firestore)
- כולם יכולים **לקרוא** את טבלת השיאים.
- רק משתמש **מחובר** יכול **להוסיף** תוצאה, ורק עם ה-uid שלו.
- הכינוי הוא 2 עד 15 תווים, הניקוד הוא מספר שלם בין 0 ל-200,000, השלב בין 1 ל-6, ואסור להוסיף שדות אחרים.
- **אין** עריכה ו**אין** מחיקה.

## העלאה ל-Firebase Hosting (GitHub Actions)
בכל push לענף `main`, GitHub מריץ את הבדיקות ואז מעלה את האתר ואת כללי האבטחה. כדי שזה יעבוד צריך להגדיר פעם אחת "מפתח שירות":

1. **Firebase Console ← Hosting ← Get started.** לוחצים Next עד הסוף, בלי להריץ את הפקודות שמוצגות שם.
2. **יוצרים חשבון שירות (Service Account):**
   - נכנסים ל-[Google Cloud Console ← IAM ← Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts?project=claude-code-game-98e23).
   - **Create service account** ← שם: `github-deploy`.
   - מוסיפים את התפקידים (Roles) **Firebase Admin** ו-**Service Usage Consumer** ← Done.
   - לוחצים על החשבון ← **Keys ← Add key ← Create new key ← JSON**. יורד קובץ.
3. **שומרים את המפתח כסוד ב-GitHub:**
   - במאגר ב-GitHub: **Settings ← Secrets and variables ← Actions ← New repository secret**.
   - Name: `FIREBASE_SERVICE_ACCOUNT`. Secret: מדביקים את **כל** התוכן של קובץ ה-JSON.
   - ⚠️ את הקובץ עצמו **לא** מעלים למאגר. אחרי ששמרתם את הסוד אפשר למחוק אותו מהמחשב.
4. **ממזגים ל-`main`**, או מריצים ידנית: **Actions ← Test & Deploy ← Run workflow** (על `main`).
5. אחרי כדקה האתר זמין בכתובת https://claude-code-game-98e23.web.app.

### העלאה ידנית מהמחשב (חלופה)
```bash
npm install
npx firebase login
npm run deploy
```

## טכנולוגיות
HTML5 Canvas, ‏CSS, ‏JavaScript (ES Modules), ‏Web Audio API, ‏Firebase Authentication, ‏Cloud Firestore ו-Firebase Hosting.
