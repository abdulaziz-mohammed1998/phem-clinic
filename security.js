
// ==========================================
// 🔐 CLINIC SECURITY
// ==========================================

const SECURITY_STORAGE = "clinic_security";
const SESSION_STORAGE = "clinic_session";
const ACTIVITY_STORAGE = "clinic_activity";

// ==========================================
// የመጀመሪያ Admin
// ==========================================

function initializeSecurity() {

    let security =
        localStorage.getItem(SECURITY_STORAGE);

    let parsedUsers = [];

    if (security) {

        try {

            parsedUsers =
                JSON.parse(security) || [];

        } catch (error) {

            parsedUsers = [];

        }

    }

    if (!security || parsedUsers.length === 0) {

        const admin = {

            id: "ADM-00001",

            username: "admin",

            password: "admin123",

            name: "ዋና አስተዳዳሪ",

            role: "ADMIN",

            doctorId: "",

            status: "ንቁ",

            createdAt:
                new Date().toISOString()

        };

        securityUsersCache =
            [admin];

        localStorage.setItem(
            SECURITY_STORAGE,
            JSON.stringify([admin])
        );

        if (
            typeof saveFirestoreCollection === "function"
        ) {

            saveFirestoreCollection("securityUsers");

        }

    } else if (
        securityUsersCache.length === 0
    ) {

        securityUsersCache =
            parsedUsers;

    }

}

// ==========================================
// የSecurity Users ማንበብ
// ==========================================

let securityUsersCache =
    JSON.parse(
        localStorage.getItem(
            SECURITY_STORAGE
        )
    ) || [];


function getSecurityUsers() {

    return securityUsersCache;

}

// ==========================================
// Security Users ማስቀመጥ
// ==========================================

function saveSecurityUsers(users) {

    securityUsersCache =
        users;

    localStorage.setItem(
        SECURITY_STORAGE,
        JSON.stringify(users)
    );

    if (
        typeof saveFirestoreCollection ===
        "function"
    ) {

        saveFirestoreCollection("securityUsers");

    }

}


if (
    typeof registerFirestoreSync === "function"
) {

    registerFirestoreSync(

        "securityUsers",

        SECURITY_STORAGE,

        function () {

            return securityUsersCache;

        },

        function (newArray) {

            securityUsersCache = newArray;

        },

        function () {

            if (
                typeof rerenderCurrentPage === "function"
            ) {

                rerenderCurrentPage();

            }

        }

    );

}


/* ==========================================
   🌐 PREFETCH (ገና login ከመግባቱ በፊት)
   ------------------------------------------
   ሌላ ስልክ ላይ አድሚን አዲስ ተጠቃሚ ልክ አሁን ፈጥሮ ከሆነ፣
   ይህ ገጹ ሲከፈት አንድ ጊዜ Firestore ን በቀጥታ ጠይቆ
   የቅርብ ጊዜውን ዝርዝር ስለሚያመጣ ወዲያውኑ መግባት ይችላሉ።
========================================== */

async function prefetchSecurityUsersFromFirestore() {

    if (
        typeof isFirebaseConfigured !== "function" ||
        !isFirebaseConfigured()
    ) {

        return;

    }

    if (
        typeof initFirebaseBackup !== "function" ||
        !initFirebaseBackup()
    ) {

        return;

    }

    try {

        const collRef =
            typeof getClinicDataCollectionRef === "function"
                ? getClinicDataCollectionRef("securityUsers")
                : null;

        if (!collRef) {

            return;

        }

        const snapshot =
            await collRef.get();

        if (!snapshot.empty) {

            securityUsersCache =
                snapshot.docs.map(
                    function (doc) {

                        return doc.data();

                    }
                );

            localStorage.setItem(
                SECURITY_STORAGE,
                JSON.stringify(securityUsersCache)
            );

        }

    } catch (error) {

        console.error(
            "Security prefetch error:",
            error
        );

    }

}

// ==========================================
// Login
// ==========================================

/* ==========================================
   🔒 PASSWORD HASHING (SHA-256)
   ------------------------------------------
   የይለፍ ቃላት ገልጠው (plaintext) እንዳይቀመጡ - ይህ
   ፋንክሽን ወደ hash ይቀይራቸዋል። አሮጌ (ገና ያልተቀየሩ)
   ቀጥተኛ password ያላቸው አካውንቶች ላይ ለውጥ ላለማምጣት፣
   loginUser() ሁለቱንም (hash እና plaintext) ማወዳደር
   ይችላል፣ በተሳካ plaintext መግቢያ ላይ በራሱ ወደ hash
   ያሳድገዋል።
========================================== */

async function hashPassword(password) {

    if (
        typeof crypto === "undefined" ||
        !crypto.subtle
    ) {

        return password;

    }

    const encoder =
        new TextEncoder();

    const data =
        encoder.encode(
            String(password)
        );

    const hashBuffer =
        await crypto.subtle.digest(
            "SHA-256",
            data
        );

    const hashArray =
        Array.from(
            new Uint8Array(hashBuffer)
        );

    return hashArray.map(
        function (b) {

            return b.toString(16).padStart(2, "0");

        }
    ).join("");

}


function looksLikeHash(value) {

    return (
        typeof value === "string" &&
        value.length === 64 &&
        /^[0-9a-f]+$/i.test(value)
    );

}


async function loginUser(username, password) {

    initializeSecurity();

    const users =
        getSecurityUsers();

    const candidate =
        users.find(
            function (item) {

                return (
                    item.username === username &&
                    item.status === "ንቁ"
                );

            }
        );

    if (!candidate) {

        return {

            success: false,

            message:
                "የተጠቃሚ ስም ወይም የይለፍ ቃል ተሳስቷል"

        };

    }

    const inputHash =
        await hashPassword(password);

    let passwordMatches = false;

    if (looksLikeHash(candidate.password)) {

        passwordMatches =
            candidate.password === inputHash;

    } else {

        passwordMatches =
            candidate.password === password;

        if (passwordMatches) {

            candidate.password =
                inputHash;

            saveSecurityUsers(users);

        }

    }

    if (!passwordMatches) {

        return {

            success: false,

            message:
                "የተጠቃሚ ስም ወይም የይለፍ ቃል ተሳስቷል"

        };

    }

    const user =
        candidate;

    const session = {

        userId:
            user.id,

        username:
            user.username,

        name:
            user.name,

        role:
            user.role,

        doctorId:
            user.doctorId || "",

        loginTime:
            new Date().toISOString()

    };

    sessionStorage.setItem(
        SESSION_STORAGE,
        JSON.stringify(session)
    );

    logActivity(
        user.id,
        user.name,
        "LOGIN",
        "ወደ ሲስተሙ ገባ"
    );

    return {

        success: true,

        user: session

    };

}

// ==========================================
// Logout
// ==========================================

function logoutUser() {

    const session =
        getCurrentSession();

    if (session) {

        logActivity(
            session.userId,
            session.name,
            "LOGOUT",
            "ከሲስተሙ ወጣ"
        );

    }

    sessionStorage.removeItem(
        SESSION_STORAGE
    );

}

// ==========================================
// Current User
// ==========================================

function getCurrentSession() {

    try {

        return JSON.parse(
            sessionStorage.getItem(
                SESSION_STORAGE
            )
        ) || null;

    } catch (error) {

        return null;

    }

}

// ==========================================
// Login መኖሩን ማረጋገጥ
// ==========================================

function isLoggedIn() {

    return getCurrentSession() !== null;

}

// ==========================================
// Admin መሆኑን ማረጋገጥ
// ==========================================

function isAdmin() {

    const session =
        getCurrentSession();

    return (
        session &&
        session.role === "ADMIN"
    );

}

// ==========================================
// ዶክተር መሆኑን ማረጋገጥ
// ==========================================

function isDoctorRole() {

    const session =
        getCurrentSession();

    return (
        session &&
        session.role === "DOCTOR"
    );

}


function getCurrentDoctorId() {

    const session =
        getCurrentSession();

    return (
        session && session.doctorId
    ) || "";

}


/* ==========================================
   🏷️ የስራ ክፍል ስሞች (department -> pageId)
========================================== */

const DEPARTMENT_PAGES = {

    "patients":
        "ካርድ ክፍል",

    "payments":
        "ካሸር",

    "laboratory":
        "ላቦራቶሪ",

    "radiology":
        "ራጅ/ኤክስሬይ",

    "pharmacy":
        "ፋርማሲ"

};


function departmentLabel(pageId) {

    return (
        DEPARTMENT_PAGES[pageId] ||
        pageId
    );

}


/* ==========================================
   🏠 የተጠቃሚ ራሱ ገጽ (home page)
========================================== */

function getUserHomePage(user) {

    if (!user) {

        return "";

    }

    if (user.role === "DOCTOR") {

        return "doctors";

    }

    return user.department || "";

}


/* ==========================================
   🔐 ለተለያዩ ገጾች - የይለፍ ቃል በማወቅ ብቻ መግባት
   (አድሚን ሁልጊዜ ይችላል፣ የራሱ ክፍል ያለው ተጠቃሚ ደግሞ
   የራሱን ገጽ ያለ ፍቃድ ይገባል፣ ሌላ ግን Username/Password
   ማወቅ አለበት)
========================================== */

async function verifyDepartmentAccess(
    pageId,
    username,
    password
) {

    const users =
        getSecurityUsers();

    const candidate =
        users.find(
            function (item) {

                return (
                    item.username === username &&
                    item.status === "ንቁ"
                );

            }
        );

    if (!candidate) {

        return false;

    }

    const inputHash =
        await hashPassword(password);

    const passwordMatches =
        looksLikeHash(candidate.password)
            ? candidate.password === inputHash
            : candidate.password === password;

    if (!passwordMatches) {

        return false;

    }

    const user =
        candidate;

    if (user.role === "ADMIN") {

        return true;

    }

    return (
        getUserHomePage(user) === pageId
    );

}

// ==========================================
// User መፍጠር
// ==========================================

async function createSecurityUser(userData) {

    if (!isAdmin()) {

        return {

            success: false,

            message:
                "ይህን ስራ ለማድረግ Admin መሆን አለብዎት"

        };

    }

    const users =
        getSecurityUsers();

    const exists =
        users.some(
            user =>
                user.username ===
                userData.username
        );

    if (exists) {

        return {

            success: false,

            message:
                "ይህ Username አስቀድሞ አለ"

        };

    }

    const newUser = {

        id:
            "USR-" +
            Date.now(),

        username:
            userData.username || "",

        password:
            await hashPassword(
                userData.password || ""
            ),

        name:
            userData.name || "",

        role:
            userData.role || "USER",

        department:
            userData.department || "",

        doctorId:
            userData.doctorId || "",

        status:
            "ንቁ",

        createdAt:
            new Date().toISOString()

    };

    users.push(newUser);

    saveSecurityUsers(users);

    logActivity(
        newUser.id,
        newUser.name,
        "CREATE_USER",
        "አዲስ ተጠቃሚ ተፈጠረ"
    );

    return {

        success: true,

        user: newUser

    };

}

// ==========================================
// 🩺 የዶክተር መግቢያ (username/password) ማስተዳደር
// doctors.js ዶክተር ሲፈጥር/ሲያርም ይህን ይጠራል
// ==========================================

async function createDoctorLogin(
    doctorId,
    username,
    password,
    fullName
) {

    const users =
        getSecurityUsers();

    const cleanUsername =
        String(username || "").trim();

    const cleanPassword =
        String(password || "").trim();

    if (
        !cleanUsername ||
        !cleanPassword
    ) {

        return {

            success: false,

            message:
                "የተጠቃሚ ስም እና የይለፍ ቃል ያስፈልጋል"

        };

    }

    const usernameTaken =
        users.some(
            function (user) {

                return (
                    user.username ===
                        cleanUsername &&
                    user.doctorId !== doctorId
                );

            }
        );

    if (usernameTaken) {

        return {

            success: false,

            message:
                "ይህ Username ቀድሞ ተይዟል"

        };

    }

    const newUser = {

        id:
            "USR-" +
            Date.now(),

        username:
            cleanUsername,

        password:
            await hashPassword(cleanPassword),

        name:
            fullName || "",

        role:
            "DOCTOR",

        doctorId:
            doctorId,

        status:
            "ንቁ",

        createdAt:
            new Date().toISOString()

    };

    users.push(newUser);

    saveSecurityUsers(users);

    return {

        success: true,

        user: newUser

    };

}


async function updateDoctorLogin(
    doctorId,
    username,
    password,
    fullName
) {

    const users =
        getSecurityUsers();

    const existing =
        users.find(
            function (user) {

                return (
                    user.doctorId ===
                        doctorId &&
                    user.role === "DOCTOR"
                );

            }
        );

    if (!existing) {

        if (username && password) {

            return createDoctorLogin(
                doctorId,
                username,
                password,
                fullName
            );

        }

        return {
            success: true
        };

    }

    const cleanUsername =
        String(username || "").trim();

    const cleanPassword =
        String(password || "").trim();

    if (cleanUsername) {

        const usernameTaken =
            users.some(
                function (user) {

                    return (
                        user.username ===
                            cleanUsername &&
                        user.id !== existing.id
                    );

                }
            );

        if (usernameTaken) {

            return {

                success: false,

                message:
                    "ይህ Username ቀድሞ ተይዟል"

            };

        }

        existing.username =
            cleanUsername;

    }

    if (cleanPassword) {

        existing.password =
            await hashPassword(cleanPassword);

    }

    existing.name =
        fullName || existing.name;

    saveSecurityUsers(users);

    return {

        success: true,

        user: existing

    };

}


function getDoctorLogin(doctorId) {

    return getSecurityUsers().find(
        function (user) {

            return (
                user.doctorId === doctorId &&
                user.role === "DOCTOR"
            );

        }
    ) || null;

}


function removeDoctorLogin(doctorId) {

    const allUsers =
        getSecurityUsers();

    const removedUser =
        allUsers.find(
            function (user) {

                return (
                    user.doctorId === doctorId &&
                    user.role === "DOCTOR"
                );

            }
        );

    const users =
        allUsers.filter(
            function (user) {

                return !(
                    user.doctorId === doctorId &&
                    user.role === "DOCTOR"
                );

            }
        );

    saveSecurityUsers(users);

    if (
        removedUser &&
        typeof deleteFirestoreDoc === "function"
    ) {

        deleteFirestoreDoc("securityUsers", removedUser.id);

    }

}

// ==========================================
// User ማቦዘን
// ==========================================

function deactivateSecurityUser(userId) {

    if (!isAdmin()) {

        return false;

    }

    const users =
        getSecurityUsers();

    const index =
        users.findIndex(
            user =>
                user.id === userId
        );

    if (index === -1) {

        return false;

    }

    users[index].status =
        "ቦዝኗል";

    saveSecurityUsers(users);

    logActivity(
        userId,
        users[index].name,
        "DEACTIVATE_USER",
        "ተጠቃሚው ታግዷል"
    );

    return true;

}

// ==========================================
// User ማንቃት
// ==========================================

function activateSecurityUser(userId) {

    if (!isAdmin()) {

        return false;

    }

    const users =
        getSecurityUsers();

    const index =
        users.findIndex(
            user =>
                user.id === userId
        );

    if (index === -1) {

        return false;

    }

    users[index].status =
        "ንቁ";

    saveSecurityUsers(users);

    logActivity(
        userId,
        users[index].name,
        "ACTIVATE_USER",
        "ተጠቃሚው ነቅቷል"
    );

    return true;

}

// ==========================================
// Activity Log
// ==========================================

let activityLogsCache =
    JSON.parse(
        localStorage.getItem(
            ACTIVITY_STORAGE
        )
    ) || [];


function getActivityLogs() {

    return activityLogsCache;

}


if (
    typeof registerFirestoreSync === "function"
) {

    registerFirestoreSync(

        "activityLogs",

        ACTIVITY_STORAGE,

        function () {

            return activityLogsCache;

        },

        function (newArray) {

            activityLogsCache = newArray;

        },

        function () {

            if (
                typeof rerenderCurrentPage === "function"
            ) {

                rerenderCurrentPage();

            }

        }

    );

}

// ==========================================
// Activity መመዝገብ
// ==========================================

function logActivity(
    userId,
    userName,
    action,
    description
) {

    const logs =
        getActivityLogs();

    logs.push({

        id:
            "LOG-" +
            Date.now(),

        userId:
            userId || "",

        userName:
            userName || "",

        action:
            action || "",

        description:
            description || "",

        date:
            new Date().toISOString()

    });

    activityLogsCache =
        logs;

    localStorage.setItem(
        ACTIVITY_STORAGE,
        JSON.stringify(logs)
    );

    if (
        typeof saveFirestoreCollection === "function"
    ) {

        saveFirestoreCollection("activityLogs");

    }

}

// ==========================================
// የታካሚ History ላይ Activity መመዝገብ
// ==========================================

function logPatientAccess(
    patientId,
    action
) {

    const session =
        getCurrentSession();

    if (!session) {

        return false;

    }

    logActivity(

        session.userId,

        session.name,

        action,

        "Patient ID: " +
        patientId

    );

    return true;

}

// ==========================================
// የዶክተር መረጃ መዝገብ
// ==========================================

function logDoctorAction(
    doctorId,
    action
) {

    const session =
        getCurrentSession();

    if (!session) {

        return false;

    }

    logActivity(

        session.userId,

        session.name,

        action,

        "Doctor ID: " +
        doctorId

    );

    return true;

}

// ==========================================
// ሙሉ Activity History
// ==========================================

function getFullActivityHistory() {

    return getActivityLogs()
        .sort(
            (a, b) =>
                new Date(b.date) -
                new Date(a.date)
        );

}

// ==========================================
// 🛡️ SAFE TEXT
// ==========================================

function escapeSecurityText(value) {

    return String(
        value ?? ""
    )
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

}

// ==========================================
// 🔑 LOGIN FORM SETUP
// ==========================================

function setupLoginForm() {

    const form =
        document.getElementById(
            "loginForm"
        );

    if (!form) {

        return;

    }

    if (form.dataset.ready === "true") {

        return;

    }

    form.dataset.ready = "true";

    form.addEventListener(
        "submit",
        async function (event) {

            event.preventDefault();

            const username =
                document.getElementById(
                    "loginUsername"
                ).value.trim();

            const password =
                document.getElementById(
                    "loginPassword"
                ).value;

            const result =
                await loginUser(
                    username,
                    password
                );

            const errorBox =
                document.getElementById(
                    "loginError"
                );

            if (!result.success) {

                if (errorBox) {

                    errorBox.textContent =
                        result.message;

                }

                return;

            }

            if (errorBox) {

                errorBox.textContent = "";

            }

            form.reset();

            if (
                typeof showApp ===
                "function"
            ) {

                showApp();

            }

        }
    );

}

// ==========================================
// 🔐 DISPLAY SECURITY PAGE
// ==========================================

function displaySecurity() {

    const container =
        document.getElementById(
            "securityContent"
        );

    if (!container) {

        return;

    }

    const session =
        getCurrentSession();

    let html = `

        <div class="security-info">

            <h2>
                🔐 የመግቢያ መረጃ
            </h2>

            <p>
                ገብተዋል እንደ:
                <strong>
                    ${escapeSecurityText(
                        session ? session.name : "-"
                    )}
                </strong>
                (${escapeSecurityText(
                    session ? session.role : "-"
                )})
            </p>

        </div>

        <hr>

    `;

    if (isAdmin()) {

        html += `

            <div class="security-form-container">

                <h2>
                    📢 ማስታወቂያ እና ጥያቄዎች
                </h2>

                <div id="noticesAdminPanel"></div>

            </div>

            <hr>

        `;

    }

    if (isAdmin()) {

        html += `

            <div class="security-form-container">

                <h2>
                    ➕ አዲስ ተጠቃሚ መመዝገቢያ
                </h2>

                <p style="color:#52606d; font-size:14px;">
                    ማስታወሻ: የዶክተር መግቢያ ራሱ
                    "ዶክተሮች" ገጽ ላይ ዶክተር ሲመዘገብ
                    አብሮ ይፈጠራል። እዚህ የሚመዘገቡት
                    ካርድ ክፍል፣ ካሸር፣ ላቦራቶሪ፣ ፋርማሲ
                    ሰራተኞች ናቸው።
                </p>

                <form
                    id="securityUserForm"
                    class="clinic-form"
                >

                    <label>
                        የተጠቃሚ ስም *
                    </label>

                    <input
                        type="text"
                        id="secUsername"
                        required
                    >

                    <label>
                        የይለፍ ቃል *
                    </label>

                    <input
                        type="text"
                        id="secPassword"
                        required
                    >

                    <label>
                        ሙሉ ስም *
                    </label>

                    <input
                        type="text"
                        id="secFullName"
                        required
                    >

                    <label>
                        ሚና (Role) *
                    </label>

                    <select
                        id="secRole"
                        required
                        onchange="toggleSecDepartmentField()"
                    >

                        <option value="USER">
                            ተጠቃሚ (የስራ ክፍል ሰራተኛ)
                        </option>

                        <option value="ADMIN">
                            አስተዳዳሪ (ADMIN)
                        </option>

                    </select>

                    <label id="secDepartmentLabel">
                        የስራ ክፍል *
                    </label>

                    <select id="secDepartment">

                        <option value="patients">
                            🗂️ ካርድ ክፍል
                        </option>

                        <option value="payments">
                            💰 ካሸር
                        </option>

                        <option value="laboratory">
                            🧪 ላቦራቶሪ
                        </option>

                        <option value="radiology">
                            🩻 ራጅ/ኤክስሬይ
                        </option>

                        <option value="pharmacy">
                            💊 ፋርማሲ
                        </option>

                    </select>

                    <button type="submit">
                        💾 ተጠቃሚ መዝግብ
                    </button>

                </form>

            </div>

            <hr>

            <div class="security-list-container">

                <h2>
                    👥 የተመዘገቡ ተጠቃሚዎች
                </h2>

                <div id="securityUserList"></div>

            </div>

            <hr>

        `;

    }

    if (isAdmin()) {

        const deviceId =
            typeof getDeviceId ===
            "function"
                ? getDeviceId()
                : "-";

        html += `

            <div class="security-form-container">

                <h2>
                    🔒 የመሳሪያ ፍቃድ (Device License)
                </h2>

                <p>
                    Device ID:
                    <strong>${escapeSecurityText(deviceId)}</strong>
                </p>

            </div>

            <hr>

        `;

        const cloudConfigured =
            typeof isFirebaseConfigured ===
            "function" &&
            isFirebaseConfigured();

        const clinicId =
            typeof getClinicBackupId ===
            "function"
                ? getClinicBackupId()
                : "-";

        const lastBackup =
            typeof getLastBackupTimeText ===
            "function"
                ? getLastBackupTimeText()
                : "-";

        html += `

            <div class="security-form-container cloud-backup-box">

                <h2>
                    ☁️ Cloud Backup
                </h2>

                ${
                    cloudConfigured
                    ? `
                        <p>
                            🆔 Clinic ID:
                            <strong>${escapeSecurityText(clinicId)}</strong>
                        </p>

                        <p>
                            🕒 የመጨረሻ Backup:
                            <span id="lastBackupTimeDisplay">${escapeSecurityText(lastBackup)}</span>
                        </p>

                        <button onclick="backupToCloud()">
                            ☁️ አሁን Backup አድርግ
                        </button>

                        <hr>

                        <h3>
                            📥 ከCloud ውሂብ መልስ (Restore)
                        </h3>

                        <p class="backup-warning">
                            ⚠️ ይህ በስልኩ ላይ ያለውን ውሂብ ይተካል!
                        </p>

                        <input
                            type="text"
                            id="restoreClinicIdInput"
                            placeholder="Clinic ID ያስገቡ"
                        >

                        <button onclick="handleRestoreFromCloud()">
                            📥 ውሂብ መልስ
                        </button>
                    `
                    : `
                        <p>
                            ☁️ Cloud Backup ገና አልተዋቀረም። ገንቢውን (Claude) ያናግሩ Firebase project ለማዋቀር።
                        </p>
                    `
                }

            </div>

            <hr>

        `;

    }

    html += `

        <div class="security-activity-container">

            <h2>
                📜 የቅርብ ጊዜ Activity
            </h2>

            <div id="securityActivityList"></div>

        </div>

    `;

    container.innerHTML = html;

    if (isAdmin()) {

        setupSecurityUserForm();

        renderSecurityUsersList();

        if (
            typeof renderNoticesAdminPanel === "function"
        ) {

            renderNoticesAdminPanel();

        }

    }

    renderSecurityActivityList();

}

// ==========================================
// 👥 SETUP + RENDER USERS
// ==========================================

function setupSecurityUserForm() {

    const form =
        document.getElementById(
            "securityUserForm"
        );

    if (!form) {

        return;

    }

    toggleSecDepartmentField();

    form.addEventListener(
        "submit",
        async function (event) {

            event.preventDefault();

            const role =
                document.getElementById(
                    "secRole"
                ).value;

            const data = {

                username:
                    document.getElementById(
                        "secUsername"
                    ).value.trim(),

                password:
                    document.getElementById(
                        "secPassword"
                    ).value,

                name:
                    document.getElementById(
                        "secFullName"
                    ).value.trim(),

                role:
                    role,

                department:
                    role === "USER"
                        ? document.getElementById(
                            "secDepartment"
                        ).value
                        : ""

            };

            const result =
                await createSecurityUser(data);

            if (!result.success) {

                alert(result.message);

                return;

            }

            alert(
                "✅ ተጠቃሚው በትክክል ተመዝግቧል።"
            );

            displaySecurity();

        }
    );

}


function toggleSecDepartmentField() {

    const roleSelect =
        document.getElementById(
            "secRole"
        );

    const departmentSelect =
        document.getElementById(
            "secDepartment"
        );

    const departmentLabelEl =
        document.getElementById(
            "secDepartmentLabel"
        );

    if (
        !roleSelect ||
        !departmentSelect ||
        !departmentLabelEl
    ) {

        return;

    }

    const isUserRole =
        roleSelect.value === "USER";

    departmentSelect.style.display =
        isUserRole ? "block" : "none";

    departmentLabelEl.style.display =
        isUserRole ? "block" : "none";

}


function renderSecurityUsersList() {

    const list =
        document.getElementById(
            "securityUserList"
        );

    if (!list) {

        return;

    }

    const users =
        getSecurityUsers();

    if (users.length === 0) {

        list.innerHTML = `
            <p>
                ምንም ተጠቃሚ አልተገኘም።
            </p>
        `;

        return;

    }

    const roleNames = {

        ADMIN: "አስተዳዳሪ",

        USER: "ተጠቃሚ",

        DOCTOR: "ዶክተር"

    };

    list.innerHTML =
        users.map(
            function (user) {

                return `

                    <div class="patient-item">

                        <h3>
                            👤
                            ${escapeSecurityText(user.name)}
                        </h3>

                        <p>
                            <strong>
                                Username:
                            </strong>
                            ${escapeSecurityText(user.username)}
                        </p>

                        <p>
                            <strong>
                                ሚና:
                            </strong>
                            ${escapeSecurityText(
                                roleNames[user.role] || user.role
                            )}
                            ${
                                user.role === "DOCTOR" && user.doctorId
                                ? " (" + escapeSecurityText(user.doctorId) + ")"
                                : ""
                            }
                            ${
                                user.role === "USER" && user.department
                                ? " - " + escapeSecurityText(departmentLabel(user.department))
                                : ""
                            }
                        </p>

                        <p>
                            <strong>
                                ሁኔታ:
                            </strong>
                            ${escapeSecurityText(user.status)}
                        </p>

                        ${
                            user.status === "ንቁ"
                            ? `<button onclick="handleDeactivateUser('${user.id}')">🚫 አግድ</button>`
                            : `<button onclick="handleActivateUser('${user.id}')">✅ ንቁ አድርግ</button>`
                        }

                    </div>

                `;

            }
        ).join("");

}


function handleDeactivateUser(userId) {

    const confirmAction =
        confirm(
            "ይህን ተጠቃሚ ማገድ ይፈልጋሉ?"
        );

    if (!confirmAction) {

        return;

    }

    deactivateSecurityUser(userId);

    displaySecurity();

}


function handleActivateUser(userId) {

    activateSecurityUser(userId);

    displaySecurity();

}


function renderSecurityActivityList() {

    const list =
        document.getElementById(
            "securityActivityList"
        );

    if (!list) {

        return;

    }

    const logs =
        getFullActivityHistory()
            .slice(0, 20);

    if (logs.length === 0) {

        list.innerHTML = `
            <p>
                ምንም Activity አልተመዘገበም።
            </p>
        `;

        return;

    }

    list.innerHTML =
        logs.map(
            function (log) {

                return `

                    <div class="patient-item">

                        <p>
                            <strong>
                                ${escapeSecurityText(log.action)}
                            </strong>
                            -
                            ${escapeSecurityText(log.userName)}
                        </p>

                        <p>
                            ${escapeSecurityText(log.description)}
                        </p>

                        <p>
                            🕒
                            ${
                                formatEthiopianDateTime(
                                    log.date
                                )
                            }
                        </p>

                    </div>

                `;

            }
        ).join("");

}

// ==========================================
// ገጹ ሲከፈት
// ==========================================

document.addEventListener(
    "DOMContentLoaded",
    function () {

        initializeSecurity();

        setupLoginForm();

        if (
            typeof prefetchSecurityUsersFromFirestore ===
            "function"
        ) {

            prefetchSecurityUsersFromFirestore();

        }

    }
);