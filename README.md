# DOCS FLOW · برنامج تنظيم المستندات

**[English](#english) · [العربية](#arabic)**

<a id="english"></a>

## English

DOCS FLOW is an Arabic, right-to-left accounting application for organizing vouchers, ledgers and financial statements. It covers the full yearly cycle: opening entry, daily vouchers, registers, trial balances, closing entries and financial statements.

It runs as a desktop application (Electron) or in a browser. It works offline, and all accounting data stays on the user's own device.

### Contents

1. [Features](#en-features)
2. [Download and first login](#en-install)
3. [Activation](#en-license)
4. [User guide](#en-guide)
5. [Accounting rules](#en-rules)
6. [Data, backup and security](#en-data)
7. [Running from source](#en-dev)
8. [Project structure](#en-structure)
9. [Local API](#en-api)
10. [Known limits](#en-limits)

<a id="en-features"></a>

### Features

| Area | What it does |
| --- | --- |
| **Vouchers** | Payment vouchers, journal entries and receipt vouchers, with automatic numbering, balance checks and the amount written out in Arabic words |
| **Chart of accounts** | Ready-made chart with more than 800 accounts, searchable by number or name, and editable |
| **Beneficiaries** | Separate entities or departments, each with its own vouchers, cost centers, fiscal years and closing |
| **Registers** | General journal, general ledger and analytical statements |
| **Trial balances** | Monthly by balances, monthly by totals, annual before closing and annual after closing |
| **Year-end closing** | Automatic closing entries, income tax calculation, profit distribution and a read-only closed year |
| **Financial statements** | Balance sheet, three current operations statements, changes in equity and cash flow, with a previous-year column where the layout has one |
| **Print designer** | Custom header and footer, logo, watermark, signatures, paper size and saved templates |
| **Excel export** | Real `.xlsx` files in right-to-left layout |
| **Attachments** | Files of any type (Excel, Word, PDF, images) stored per beneficiary |
| **Backup** | One encrypted `.docsbak` file that can be merged into existing data or replace it |

<a id="en-install"></a>

### Download and first login

1. Open the [Releases page](https://github.com/ibn5imi1/documents_app/releases/latest) and download the Windows installer.
2. Run it and choose the installation folder. The installer is not code-signed, so Windows may ask you to confirm.
3. Log in with the default account:

| Username | Password |
| --- | --- |
| `admin` | `admin` |

> Change the password from **الإعدادات** (Settings) right after the first login. The login screen shows these default details until you change the username or password.

The code on the `master` branch may be newer than the latest release.

<a id="en-license"></a>

### Activation

The desktop application works for **14 days** without a key. After that it needs an activation key, which lasts a lifetime on that device.

- The 14 days start by themselves the first time the application opens. No registration is needed.
- During this period, the title bar shows the days left. Click it to activate at any time.
- After that, the activation screen opens instead of the application. Your data is kept and appears as it was once you activate.

**To activate:**

1. Open the activation screen and press **نسخ** to copy the device number (**رقم الجهاز**).
2. Send it to the developer using the phone number or email shown on the same screen.
3. Paste the key you receive into **مفتاح التفعيل** and press **تفعيل**.

Each key works on one device only. Activation does not need the internet.

The developer can stop the activation of a device. When the device is online, the application checks for this at startup and every few minutes while it is open. If the activation was stopped, the application locks and stays locked, even offline, until the developer restores it and the device connects again. Data is kept.

If the device is replaced or Windows is reinstalled, the device number may change and a new key is needed.

<a id="en-guide"></a>

### User guide

The interface is in Arabic, so the menu names below are given as they appear on screen.

#### Recommended first steps

1. **الإعدادات** (Settings): enter the organization name and logo, and change the password.
2. **إضافات** (Additions): add beneficiaries, currencies, positions and fixed signatures.
3. **الدليل** (Guide): review the chart of accounts and add cost centers.
4. Choose the beneficiary and the fiscal year from the top bar.
5. Enter journal entry number 1, which is the opening entry, or tick **تجاوز الافتتاحي** if there are no opening balances. Then start entering daily vouchers.

The top bar controls everything you see: each page shows only the selected **beneficiary** and **fiscal year**.

#### الدليل (Guide)

- **الدليل المحاسبي**: the chart of accounts, shared by all beneficiaries. You can add, edit, delete, search, print and export.
- **مراكز التكلفة**: cost centers, separate for each beneficiary.

#### مستندات (Vouchers)

- **مستند صرف** (payment voucher): payee, cheque number and date, currency, description, up to four signatures and debit/credit lines.
- **مستند قيد** (journal entry): entry type, supporting document number and date, debit/credit lines and an optional cost center per line.
  - **افتتاح تلقائي** (automatic opening) fills the opening entry from last year's final balances.
  - **غلق تلقائي** and **احتساب تلقائي** (automatic closing and calculation) fill the closing entries.
- **وصل قبض** (receipt voucher): received by cash, cheque or bank transfer. A cheque requires its number, and a transfer requires an IBAN.

Each voucher can be saved, or saved and printed in one step. A payment voucher or journal entry can be marked **بطال** (void), which keeps it on record but leaves it out of all balances.

Right-click any field in the desktop application to cut, copy, paste or select all. Locked fields can also be selected and copied.

#### بحث (Search)

There is one search page for each voucher type. Search by period, or by a value such as voucher number, cheque number, entry type or IBAN. From the results you can edit, delete, export to Excel, or press **كشف** to see every detail of a voucher.

#### التقارير (Reports)

- **سجل اليومية العامة**: the general journal, with columns grouped by the first two digits of the account number, or by the first digit only.
- **سجل الأستاذ العام**: the general ledger for one account and its sub-accounts, or for all accounts.
- **الكشوفات التحليلية**: analytical statements, with balances before closing.
- **الميزان**: the four trial balances.

#### القوائم المالية (Financial statements)

| Page | Statement |
| --- | --- |
| الميزانية العمومية | Balance sheet |
| بيان العمليات الجارية | Current operations by function |
| كشف العمليات الجارية | Current operations by nature of expense |
| عمليات جارية | Current operations in two stages, with tax and distribution |
| قائمة التغيرات في حقوق الملكية | Changes in equity |
| كشف التدفق النقدي | Cash flow, direct method |

All six statements are calculated from the saved payment vouchers and journal entries, for the selected beneficiary and fiscal year. They can be printed and exported to Excel.

- **Balance sheet:** balances at the end of the year. If the year is not closed yet, its result so far is included in equity so that both sides match.
- **Current operations:** movement of the year before the closing entries. Income tax comes from the tax entry, or is estimated at 15% if it has not been recorded.
- **By function:** expenses are grouped by cost centers starting with 5, 6, 7 or 8. An expense with no such center is counted as administrative (8).
- **Changes in equity:** opening balance, the year's changes and closing balance.
- **Cash flow:** actual movement of the cash account (134) and its sub-accounts.

#### إضافات (Additions)

Add currencies, beneficiaries, fiscal years, entry types, positions and fixed signatures. Fixed signatures are printed automatically under the trial balances, the general ledger and the general journal.

#### الأوليات (Attachments)

Choose a specific beneficiary, then open **الأوليات** from the top of the side menu. You can add files up to 100 MB each, then open, download, rename or delete them, and set the beneficiary's logo.

#### Printing

Every print goes through the print designer, where you can:

- choose A3, A4, A5 or Letter, the orientation and the margins;
- add text, images, lines and the logo to the header and footer;
- add a text or image watermark;
- hide columns and set their widths;
- split wide tables across sheets marked A1, A2, B1, B2;
- save the design as a template and use it again.

On the desktop, pages open as a PDF in your default viewer, ready to print or save.

<a id="en-rules"></a>

### Accounting rules

**Account groups:** the first digit of the account number sets the group.

| 1 | 2 | 3 | 4 |
| --- | --- | --- | --- |
| Assets | Liabilities and equity | Expenses | Revenues |

**Vouchers**

- A payment voucher or journal entry is saved only when total debit equals total credit.
- A single line holds a debit or a credit, never both.
- The voucher date must fall inside the selected fiscal year (1 January to 31 December).
- Numbering restarts at 1 every year. The suggested number is the smallest unused one, and it can be changed.
- Journal entry number 1 is always the opening entry. If it is skipped with **تجاوز الافتتاحي**, numbering for that year starts at 2, and you can still add number 1 later.

**Receipts:** receipt vouchers do not enter the ledger directly. They are posted by a **قيد إثبات الإيرادات** (revenue recognition entry), which collects the receipts of a chosen period.

**Automatic opening:** the entry takes the final ledger balance of every account starting with 1 or 2 in the previous year, for the same beneficiary. Debit balances go to debit and credit balances to credit. Close the previous year first. If it is still open, the application fills the balances and shows a warning, but they usually do not balance, so the entry cannot be saved.

**Year-end closing** is done in this order:

| Step | Entry | Automatic result |
| --- | --- | --- |
| 1 | Close expenses, and close revenues (in either order) | Accounts starting with 3 and 4 are closed to account 2691 |
| 2 | Income tax | 15% of the 2691 balance: debit 2691, credit 2585 |
| 3 | Close current activity | Debit 2691, credit 2631 (95%) and 2625 (5%) |

- Automatically filled tables are locked, except amounts with a decimal part, such as 1,234.5. In closing entries, changing one adjusts the opposite amount when there is a single amount to adjust. In the opening entry, no other account is changed.
- In a deficit there is no tax step, and the balance is moved to account 2632.
- After step 1 begins, no new vouchers can be added except the remaining closing entries.
- After step 3 the year is closed and read-only.
- **فتح الغلق** reopens a closed year by deleting its closing entries, after a warning.

<a id="en-data"></a>

### Data, backup and security

| How it runs | Where data is stored |
| --- | --- |
| Installed desktop app | `data` folder inside the app's user-data folder (under `%APPDATA%` on Windows) |
| From source with `npm start` | `data/` folder inside the project |
| Static website, no server | The browser's own storage (`localStorage`, and IndexedDB for attachments) |

In the first two cases, `db.json` holds the records, `db.backup.json` holds the version before the last save, and `files/` holds the attachments.

- **Backup:** Settings, then **حفظ نسخة احتياطية**. The file contains all records, templates and the login account, and can include attachments.
- **Restore:** either add the backup to the current data, or delete the current data and replace it.
- **Encryption:** backups use AES-256-GCM. Set your own backup password if the file contains sensitive data or will leave your device. A lost backup password cannot be recovered.
- **Forgotten login password:** use **نسيت كلمة المرور؟** on the login screen. It saves a backup first, then resets the login to `admin` / `admin` without touching your data.
- **Network:** the local server listens on `127.0.0.1` only, so other devices on the network cannot reach it.
- **Activation:** it is checked on the device itself. When online, the desktop application downloads a signed list of stopped devices from GitHub. Neither your records nor your device number is sent.
- **Login:** the password is stored as a salted hash. The login protects the interface; `db.json` itself is not encrypted, so protect the computer with its own user account.

<a id="en-dev"></a>

### Running from source

**Requirements:** [Node.js](https://nodejs.org) 22.12 or newer, npm and Git.

The desktop application is on the `master` branch, and the website is on `main`.

```bash
git clone -b master https://github.com/ibn5imi1/documents_app.git
cd documents_app
npm install
```

Then run it as a desktop application:

```bash
npm run app
```

`npm run app` and `npm run build` need the file `electron/licenseConfig.js`, which holds the public activation key and the address of the list of stopped devices. The developer generates it. `npm run build` stops with a message if the file is missing or invalid. The contact details shown on the activation screen are in `electron/contact.js`.

| Command | Purpose |
| --- | --- |
| `npm run app` | Build the interface and open it in Electron |
| `npm run build` | Check the activation configuration, then build the installer into `release/` |
| `npm run build:web` | Build the interface only, into `dist/` |
| `npm start` | Run the local server on port 3000 (run `build:web` first) |
| `npm run dev` | Development mode. Needs `npm install -D concurrently` once |
| `npm run deploy` | Publish `dist/` to the `gh-pages` branch |

`npm run build` creates an installer for the system it runs on: NSIS on Windows, DMG on macOS and AppImage on Linux.

**Built with:** JavaScript (ES modules, no UI framework), HTML, CSS, [Vite](https://vite.dev), [Electron](https://www.electronjs.org), [electron-builder](https://www.electron.build), [ExcelJS](https://github.com/exceljs/exceljs) and Node.js.

<a id="en-structure"></a>

### Project structure

```text
documents_app/
├── electron/          Desktop window, activation, right-click menu, file saving, PDF printing
├── scripts/           Activation check before building
├── server/            Local server and JSON data store
├── src/
│   ├── main.js        Login, navigation, page registration
│   ├── core/          Shared logic: storage, fiscal year, printing, Excel, backup
│   ├── pages/
│   │   ├── guide/       Chart of accounts, cost centers
│   │   ├── documents/   Payment, journal and receipt vouchers
│   │   ├── reports/     Voucher search pages
│   │   ├── registers/   General journal, ledger, analytical statements
│   │   ├── balance/     Trial balances
│   │   ├── financial/   Financial statements
│   │   ├── awwaliyat/   Attachments
│   │   └── settings/    Additions and settings
│   └── styles/        Shared and per-page styles
├── build/             Application icon
├── index.html
└── map                Detailed file map (in Arabic)
```

To add a page, create its file under `src/pages/`, add it to `PAGES` in `src/main.js`, and add its menu item to `index.html`.

<a id="en-api"></a>

### Local API

The server accepts requests from the same device only.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/data` | Read all data |
| `PUT` | `/api/data` | Replace all data (used by restore) |
| `PUT` | `/api/data/:key` | Save one list, for example `docs:payment-vouchers:all` |
| `GET` `PUT` `DELETE` | `/api/files/:id` | Read, save or delete an attachment |
| `POST` | `/api/files-prune` | Delete unused attachments |

<a id="en-limits"></a>

### Known limits

- An activation key belongs to one device and cannot be moved to another.
- When the activation of a device is stopped, the application locks only after that device connects to the internet.
- There is one login account. There are no separate users or permissions.
- Currencies are recorded on vouchers but not converted. Registers, trial balances and statements add amounts as entered, so use one currency per beneficiary and year if you need accurate totals.
- The interface is in Arabic only.
- The website version keeps data in one browser. Clearing the browser's data deletes it, so save backups regularly.

### License

This repository does not include an open-source license.

### Author

Developed by **Mohammed Ahmed** · [@ibn5imi1](https://github.com/ibn5imi1)

To report a problem or suggest a feature, open an [issue](https://github.com/ibn5imi1/documents_app/issues).

---

<a id="arabic"></a>

<div dir="rtl">

## العربية

برنامج تنظيم المستندات (DOCS FLOW) تطبيق محاسبي عربي لتنظيم المستندات والسجلات والقوائم المالية. يغطي السنة المالية كاملة: القيد الافتتاحي، المستندات اليومية، السجلات، موازين المراجعة، قيود الغلق، ثم القوائم المالية.

يعمل كبرنامج سطح مكتب (Electron) أو في المتصفح. لا يحتاج إلى إنترنت، وتبقى كل البيانات المحاسبية على جهاز المستخدم.

### المحتويات

1. [المميزات](#ar-features)
2. [التحميل وأول دخول](#ar-install)
3. [التفعيل](#ar-license)
4. [دليل الاستخدام](#ar-guide)
5. [القواعد المحاسبية](#ar-rules)
6. [البيانات والنسخ الاحتياطي والأمان](#ar-data)
7. [التشغيل من الكود](#ar-dev)
8. [هيكل المشروع](#ar-structure)
9. [الواجهة البرمجية المحلية](#ar-api)
10. [حدود معروفة](#ar-limits)

<a id="ar-features"></a>

### المميزات

| القسم | ما يقدمه |
| --- | --- |
| **المستندات** | مستند صرف ومستند قيد ووصل قبض، مع ترقيم تلقائي وفحص التوازن وكتابة المبلغ بالحروف |
| **الدليل المحاسبي** | دليل جاهز فيه أكثر من 800 حساب، مع البحث بالرقم أو الاسم وإمكانية التعديل |
| **الجهات المستفيدة** | جهات أو أقسام مستقلة، لكل منها مستنداتها ومراكز تكلفتها وسنواتها المالية وغلقها |
| **السجلات** | سجل اليومية العامة، وسجل الأستاذ العام، والكشوفات التحليلية |
| **موازين المراجعة** | شهري بالأرصدة، وشهري بالمجاميع، وسنوي قبل الغلق، وسنوي بعد الغلق |
| **غلق السنة** | قيود غلق تلقائية، واحتساب ضريبة الدخل، وتوزيع الفائض، والسنة المغلقة للعرض فقط |
| **القوائم المالية** | الميزانية العمومية، وثلاث قوائم للعمليات الجارية، والتغيرات في حقوق الملكية، والتدفق النقدي، مع عمود السنة السابقة في القوائم التي يتضمنها شكلها |
| **مصمم الطباعة** | رأس وتذييل وشعار وعلامة مائية وتواقيع ومقاس ورق وتصاميم محفوظة |
| **تصدير Excel** | ملفات <span dir="ltr">`.xlsx`</span> حقيقية من اليمين إلى اليسار |
| **الأوليات** | ملفات من أي نوع (Excel وWord وPDF وصور) محفوظة لكل جهة مستفيدة |
| **النسخ الاحتياطي** | ملف واحد مشفّر <span dir="ltr">`.docsbak`</span> يُضاف فوق البيانات الحالية أو يحل محلها |

<a id="ar-install"></a>

### التحميل وأول دخول

1. افتح [صفحة الإصدارات](https://github.com/ibn5imi1/documents_app/releases/latest) وحمّل ملف التثبيت لويندوز.
2. شغّل الملف واختر مجلد التثبيت. الملف غير موقّع رقمياً، لذلك قد يطلب ويندوز التأكيد.
3. ادخل بالحساب الافتراضي:

| اسم المستخدم | كلمة المرور |
| --- | --- |
| `admin` | `admin` |

> غيّر كلمة المرور من **الإعدادات** بعد أول دخول مباشرة. تعرض شاشة الدخول هذه البيانات الافتراضية إلى أن تغيّر اسم المستخدم أو كلمة المرور.

قد يكون الكود في فرع `master` أحدث من آخر إصدار منشور.

<a id="ar-license"></a>

### التفعيل

يعمل برنامج سطح المكتب لمدة **14 يوماً** بدون مفتاح. بعدها يحتاج إلى مفتاح تفعيل يبقى مدى الحياة على الجهاز نفسه.

- تبدأ المدة تلقائياً عند فتح البرنامج أول مرة، ولا تحتاج إلى تسجيل.
- خلال هذه المدة يعرض شريط العنوان الأيام الباقية. اضغط عليه للتفعيل في أي وقت.
- بعدها تظهر شاشة التفعيل بدل البرنامج. تبقى بياناتك محفوظة، وتظهر كما هي بعد التفعيل.

**طريقة التفعيل:**

1. افتح شاشة التفعيل واضغط **نسخ** لنسخ **رقم الجهاز**.
2. أرسله إلى المطوّر عن طريق الهاتف أو البريد الظاهرين في الشاشة نفسها.
3. الصق المفتاح الذي يصلك في خانة **مفتاح التفعيل** واضغط **تفعيل**.

كل مفتاح يعمل على جهاز واحد فقط، والتفعيل لا يحتاج إلى إنترنت.

يستطيع المطوّر إيقاف تفعيل جهاز. عندما يكون الجهاز متصلاً بالإنترنت يتحقق البرنامج من ذلك عند فتحه ثم كل بضع دقائق. إذا أُوقف التفعيل يُقفل البرنامج ويبقى مقفلاً حتى بدون إنترنت، إلى أن يعيد المطوّر تفعيله ويتصل الجهاز من جديد. وتبقى البيانات محفوظة.

إذا استُبدل الجهاز أو أُعيد تثبيت ويندوز فقد يتغير رقم الجهاز، ويلزم عندها مفتاح جديد.

<a id="ar-guide"></a>

### دليل الاستخدام

#### الخطوات الأولى

1. **الإعدادات**: اكتب اسم المؤسسة وأضف شعارها، وغيّر كلمة المرور.
2. **إضافات**: أضف الجهات المستفيدة والعملات والمناصب والتواقيع الثابتة.
3. **الدليل**: راجع الدليل المحاسبي وأضف مراكز التكلفة.
4. اختر الجهة المستفيدة والسنة المالية من الشريط العلوي.
5. أدخل مستند القيد رقم 1، وهو القيد الافتتاحي، أو اختر **تجاوز الافتتاحي** إذا لم تكن هناك أرصدة افتتاحية. ثم ابدأ بالمستندات اليومية.

الشريط العلوي يتحكم في كل ما تراه: كل صفحة تعرض **الجهة المستفيدة** و**السنة المالية** المختارتين فقط.

#### الدليل

- **الدليل المحاسبي**: مشترك بين كل الجهات. يمكن الإضافة والتعديل والحذف والبحث والطباعة والتصدير.
- **مراكز التكلفة**: مستقلة لكل جهة مستفيدة.

#### مستندات

- **مستند صرف**: المستفيد، ورقم الصك وتاريخه، والعملة، والبيان، وحتى أربعة تواقيع، وأسطر المدين والدائن.
- **مستند قيد**: نوع القيد، ورقم السند وتاريخه، وأسطر المدين والدائن، ومركز تكلفة اختياري لكل سطر.
  - **افتتاح تلقائي** يملأ القيد الافتتاحي من الأرصدة النهائية للسنة السابقة.
  - **غلق تلقائي** و**احتساب تلقائي** يملآن قيود الغلق.
- **وصل قبض**: القبض نقداً أو بصك أو بحوالة. الصك يتطلب رقمه، والحوالة تتطلب رقم IBAN.

يمكن حفظ المستند، أو حفظه وطباعته بخطوة واحدة. ويمكن تعليم مستند الصرف أو القيد بأنه **بطال**، فيبقى محفوظاً ولا يدخل في أي رصيد.

في برنامج سطح المكتب اضغط بالزر الأيمن على أي حقل للقص أو النسخ أو اللصق أو تحديد الكل. ويمكن تحديد الحقول المقفلة ونسخها أيضاً.

#### بحث

لكل نوع من المستندات صفحة بحث. ابحث بالفترة، أو بقيمة مثل رقم المستند أو رقم الصك أو نوع القيد أو رقم IBAN. ومن النتائج يمكنك التعديل والحذف والتصدير إلى Excel، أو الضغط على **كشف** لرؤية كل تفاصيل المستند.

#### التقارير

- **سجل اليومية العامة**: أعمدته مجمّعة حسب أول رقمين من رقم الدليل، أو حسب أول رقم فقط عند اختيار «المستوى الأحادي».
- **سجل الأستاذ العام**: لحساب واحد مع حساباته التابعة، أو لجميع الحسابات.
- **الكشوفات التحليلية**: الأرصدة قبل الغلق.
- **الميزان**: موازين المراجعة الأربعة.

#### القوائم المالية

| القائمة | محتواها |
| --- | --- |
| الميزانية العمومية | الأصول والالتزامات وحقوق الملكية في آخر السنة |
| بيان العمليات الجارية | النتيجة حسب وظيفة المصروف |
| كشف العمليات الجارية | النتيجة حسب طبيعة المصروف |
| عمليات جارية | النتيجة على مرحلتين مع الضريبة والتوزيع |
| قائمة التغيرات في حقوق الملكية | حركة حقوق الملكية خلال السنة |
| كشف التدفق النقدي | حركة النقد بالطريقة المباشرة |

تُحسب القوائم الست كلها من مستندات الصرف ومستندات القيد المحفوظة، للجهة المستفيدة والسنة المالية المختارتين، ويمكن طباعتها وتصديرها إلى Excel.

- **الميزانية العمومية:** أرصدة آخر السنة. إذا لم تُغلق السنة بعد، تدخل نتيجتها الحالية في حقوق الملكية حتى يتطابق الطرفان.
- **العمليات الجارية:** حركة السنة قبل قيود الغلق. تؤخذ ضريبة الدخل من القيد الختامي، أو تُقدَّر بنسبة 15% إذا لم تُسجَّل.
- **حسب الوظيفة:** تُجمع المصروفات حسب مراكز التكلفة التي تبدأ بـ 5 أو 6 أو 7 أو 8. المصروف الذي ليس له مركز منها يُحسب ضمن الإدارية (8).
- **التغيرات في حقوق الملكية:** رصيد أول السنة، ثم تغيرات السنة، ثم رصيد آخرها.
- **التدفق النقدي:** الحركة الفعلية لحساب النقود (134) وحساباته التابعة.

#### إضافات

لإضافة العملات والجهات المستفيدة والسنوات المالية وأنواع القيود والمناصب والتواقيع الثابتة. التواقيع الثابتة تُطبع تلقائياً أسفل موازين المراجعة وسجل الأستاذ العام وسجل اليومية العامة.

#### الأوليات

اختر جهة مستفيدة محددة، ثم افتح **الأوليات** من أعلى القائمة الجانبية. يمكنك إضافة ملفات حتى 100 ميغابايت للملف الواحد، ثم فتحها وتحميلها وتعديل اسمها وحذفها، ووضع شعار للجهة.

#### الطباعة

كل طباعة تمر عبر مصمم الطباعة، وفيه يمكنك:

- اختيار الورق A3 أو A4 أو A5 أو Letter، والاتجاه والهوامش؛
- إضافة نصوص وصور وخطوط والشعار إلى الرأس والتذييل؛
- إضافة علامة مائية نصية أو صورة؛
- إخفاء الأعمدة وضبط عرضها؛
- تقسيم الجدول العريض على أوراق مرمّزة A1 وA2 وB1 وB2؛
- حفظ التصميم واستعماله مرة أخرى.

في برنامج سطح المكتب تُفتح الصفحات كملف PDF في عارض PDF الافتراضي، جاهزة للطباعة أو الحفظ.

<a id="ar-rules"></a>

### القواعد المحاسبية

**مجموعات الحسابات:** أول رقم من رقم الدليل يحدد المجموعة.

| 1 | 2 | 3 | 4 |
| --- | --- | --- | --- |
| الأصول | الالتزامات وحقوق الملكية | المصروفات | الإيرادات |

**المستندات**

- لا يُحفظ مستند الصرف أو القيد إلا إذا تساوى مجموع المدين ومجموع الدائن.
- السطر الواحد فيه مدين أو دائن، ولا يجتمعان.
- يجب أن يكون تاريخ المستند داخل السنة المالية المختارة (من 1/1 إلى 12/31).
- يبدأ الترقيم من 1 في كل سنة. الرقم المقترح هو أصغر رقم غير مستعمل، ويمكن تغييره.
- مستند القيد رقم 1 هو القيد الافتتاحي دائماً. عند اختيار **تجاوز الافتتاحي** يبدأ ترقيم تلك السنة من 2، ويمكنك إضافة الرقم 1 لاحقاً.

**وصولات القبض:** لا تدخل في سجل الأستاذ مباشرة، بل عن طريق **قيد إثبات الإيرادات** الذي يجمع وصولات فترة تختارها.

**الافتتاح التلقائي:** يأخذ القيد الرصيد النهائي في سجل الأستاذ لكل حساب يبدأ بـ 1 أو 2 في السنة السابقة، للجهة المستفيدة نفسها. الرصيد المدين يوضع في المدين، والدائن في الدائن. أغلق السنة السابقة أولاً. إذا لم تكن مغلقة يملأ البرنامج الأرصدة ويعرض تنبيهاً، لكنها لا تتوازن غالباً فلا يمكن حفظ القيد.

**غلق السنة** يتم بهذا الترتيب:

| الخطوة | القيد | النتيجة التلقائية |
| --- | --- | --- |
| 1 | غلق المصروفات وغلق الإيرادات (بأي ترتيب) | تُغلق الحسابات التي تبدأ بـ 3 و4 في الحساب 2691 |
| 2 | قيد ختامي / إثبات ضريبة الدخل | ‏15% من رصيد 2691: مدين 2691 ودائن 2585 |
| 3 | غلق النشاط الجاري | مدين 2691، ودائن 2631 (95%) و2625 (5%) |

- الجدول المملوء تلقائياً مقفل، ما عدا المبالغ التي بها فاصلة عشرية مثل 1,234.5. في قيود الغلق يتغيّر المبلغ المقابل تلقائياً عند التعديل إذا كان هناك مبلغ واحد يمكن تعديله. وفي القيد الافتتاحي لا يتغيّر أي حساب آخر.
- في حالة العجز لا توجد خطوة ضريبة، ويُنقل الرصيد إلى الحساب 2632.
- بعد بدء الخطوة الأولى لا يُضاف أي مستند جديد إلا قيود الغلق الباقية.
- بعد الخطوة الثالثة تصبح السنة مغلقة وللعرض فقط.
- زر **فتح الغلق** يعيد فتح السنة المغلقة بحذف قيود الغلق بعد تحذير.

<a id="ar-data"></a>

### البيانات والنسخ الاحتياطي والأمان

| طريقة التشغيل | مكان حفظ البيانات |
| --- | --- |
| البرنامج المثبّت | مجلد `data` داخل مجلد بيانات البرنامج (تحت <span dir="ltr">`%APPDATA%`</span> في ويندوز) |
| من الكود بالأمر `npm start` | مجلد <span dir="ltr">`data/`</span> داخل المشروع |
| موقع ثابت بدون خادم | تخزين المتصفح نفسه (`localStorage`، وIndexedDB لملفات الأوليات) |

في الحالتين الأولى والثانية: الملف `db.json` فيه السجلات، و`db.backup.json` فيه النسخة التي قبل آخر حفظ، والمجلد <span dir="ltr">`files/`</span> فيه ملفات الأوليات.

- **النسخ الاحتياطي:** من الإعدادات ثم **حفظ نسخة احتياطية**. يحتوي الملف على كل السجلات والتصاميم وحساب الدخول، ويمكن أن يشمل ملفات الأوليات.
- **الاستيراد:** إضافة النسخة فوق البيانات الحالية، أو حذف البيانات الحالية ووضع النسخة مكانها.
- **التشفير:** النسخ مشفّرة بطريقة AES-256-GCM. ضع كلمة سر خاصة بالنسخة إذا كانت فيها بيانات حساسة أو ستخرج من جهازك. ولا يمكن استرجاع كلمة سر النسخة إذا ضاعت.
- **نسيان كلمة مرور الدخول:** اضغط **نسيت كلمة المرور؟** في شاشة الدخول. يحفظ البرنامج نسخة احتياطية أولاً، ثم يعيد الدخول إلى `admin` / `admin` دون تغيير بياناتك.
- **الشبكة:** الخادم المحلي يعمل على `127.0.0.1` فقط، فلا تصل إليه الأجهزة الأخرى في الشبكة.
- **التفعيل:** يتم التحقق منه على الجهاز نفسه. وعند توفر الإنترنت ينزّل برنامج سطح المكتب من GitHub قائمة موقّعة بالأجهزة الموقوفة، ولا يرسل سجلاتك ولا رقم جهازك.
- **الدخول:** تُحفظ كلمة المرور كبصمة (hash) مع قيمة عشوائية (salt). الدخول يحمي الواجهة فقط، أما الملف `db.json` نفسه فغير مشفّر، لذلك احمِ الجهاز بحساب ويندوز خاص بك.

<a id="ar-dev"></a>

### التشغيل من الكود

**المتطلبات:** [Node.js](https://nodejs.org) إصدار 22.12 أو أحدث، وnpm، وGit.

برنامج سطح المكتب في فرع `master`، والموقع في فرع `main`.

<div dir="ltr">

```bash
git clone -b master https://github.com/ibn5imi1/documents_app.git
cd documents_app
npm install
```

</div>

ثم شغّله كبرنامج سطح مكتب:

<div dir="ltr">

```bash
npm run app
```

</div>

يحتاج الأمران `npm run app` و`npm run build` إلى الملف `electron/licenseConfig.js`، وفيه المفتاح العام للتفعيل ورابط قائمة الأجهزة الموقوفة. المطوّر هو من يولّد هذا الملف. ويتوقف `npm run build` برسالة إذا كان الملف ناقصاً أو غير صالح. أما بيانات التواصل الظاهرة في شاشة التفعيل ففي الملف `electron/contact.js`.

| الأمر | الوظيفة |
| --- | --- |
| `npm run app` | بناء الواجهة وفتحها في Electron |
| `npm run build` | فحص إعداد التفعيل، ثم إنشاء ملف التثبيت في مجلد <span dir="ltr">`release/`</span> |
| `npm run build:web` | بناء الواجهة فقط في مجلد <span dir="ltr">`dist/`</span> |
| `npm start` | تشغيل الخادم المحلي على المنفذ 3000 (بعد `build:web`) |
| `npm run dev` | وضع التطوير. يحتاج تنفيذ `npm install -D concurrently` مرة واحدة |
| `npm run deploy` | نشر <span dir="ltr">`dist/`</span> إلى فرع `gh-pages` |

الأمر `npm run build` ينشئ ملف تثبيت للنظام الذي يعمل عليه: NSIS على ويندوز، وDMG على ماك، وAppImage على لينكس.

**التقنيات:** JavaScript (وحدات ES بدون إطار واجهات)، وHTML، وCSS، و[Vite](https://vite.dev)، و[Electron](https://www.electronjs.org)، و[electron-builder](https://www.electron.build)، و[ExcelJS](https://github.com/exceljs/exceljs)، وNode.js.

<a id="ar-structure"></a>

### هيكل المشروع

| المسار | المحتوى |
| --- | --- |
| <span dir="ltr">`electron/`</span> | نافذة البرنامج، والتفعيل، وقائمة الزر الأيمن، وحفظ الملفات، والطباعة إلى PDF |
| <span dir="ltr">`scripts/`</span> | فحص التفعيل قبل البناء |
| <span dir="ltr">`server/`</span> | الخادم المحلي وملف البيانات |
| `src/main.js` | الدخول والتنقل وتسجيل الصفحات |
| <span dir="ltr">`src/core/`</span> | المنطق المشترك: التخزين والسنة المالية والطباعة وExcel والنسخ الاحتياطي |
| <span dir="ltr">`src/pages/guide/`</span> | الدليل المحاسبي ومراكز التكلفة |
| <span dir="ltr">`src/pages/documents/`</span> | مستند الصرف ومستند القيد ووصل القبض |
| <span dir="ltr">`src/pages/reports/`</span> | صفحات البحث |
| <span dir="ltr">`src/pages/registers/`</span> | اليومية العامة والأستاذ العام والكشوفات التحليلية |
| <span dir="ltr">`src/pages/balance/`</span> | موازين المراجعة |
| <span dir="ltr">`src/pages/financial/`</span> | القوائم المالية |
| <span dir="ltr">`src/pages/awwaliyat/`</span> | الأوليات |
| <span dir="ltr">`src/pages/settings/`</span> | الإضافات والإعدادات |
| <span dir="ltr">`src/styles/`</span> | التنسيقات المشتركة وتنسيق كل صفحة |
| `map` | خريطة مفصلة لكل ملفات المشروع |

لإضافة صفحة: أنشئ ملفها داخل <span dir="ltr">`src/pages/`</span>، وأضفها إلى `PAGES` في `src/main.js`، ثم أضف عنصرها في القائمة داخل `index.html`.

<a id="ar-api"></a>

### الواجهة البرمجية المحلية

يقبل الخادم الطلبات من الجهاز نفسه فقط.

| الطريقة | المسار | الوظيفة |
| --- | --- | --- |
| `GET` | <span dir="ltr">`/api/data`</span> | قراءة كل البيانات |
| `PUT` | <span dir="ltr">`/api/data`</span> | استبدال كل البيانات (عند الاستيراد) |
| `PUT` | <span dir="ltr">`/api/data/:key`</span> | حفظ قائمة واحدة، مثل `docs:payment-vouchers:all` |
| `GET` `PUT` `DELETE` | <span dir="ltr">`/api/files/:id`</span> | قراءة ملف من الأوليات أو حفظه أو حذفه |
| `POST` | <span dir="ltr">`/api/files-prune`</span> | حذف الملفات غير المستعملة |

<a id="ar-limits"></a>

### حدود معروفة

- عند إيقاف تفعيل جهاز لا يُقفل البرنامج إلا بعد اتصال ذلك الجهاز بالإنترنت.
- مفتاح التفعيل خاص بجهاز واحد ولا يُنقل إلى جهاز آخر.
- يوجد حساب دخول واحد، ولا يوجد تعدد مستخدمين أو صلاحيات.
- تُسجَّل العملة على المستند دون تحويل. السجلات والموازين والقوائم تجمع المبالغ كما أُدخلت، لذلك استعمل عملة واحدة لكل جهة وسنة إذا أردت مجاميع دقيقة.
- الواجهة بالعربية فقط.
- نسخة الموقع تحفظ البيانات في متصفح واحد، ومسح بيانات المتصفح يحذفها، فاحفظ نسخاً احتياطية باستمرار.

### الترخيص

لا يتضمن هذا المستودع رخصة مفتوحة المصدر.

### المطوّر

برمجة وتطوير: **محمد أحمد** · [@ibn5imi1](https://github.com/ibn5imi1)

للإبلاغ عن مشكلة أو اقتراح ميزة، افتح [Issue](https://github.com/ibn5imi1/documents_app/issues).

</div>
