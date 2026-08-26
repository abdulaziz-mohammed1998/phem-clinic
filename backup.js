
/* ==========================================
   ☁️ CLOUD BACKUP (Firebase Firestore)
   ------------------------------------------
   ማስታወሻ፦ ከታች ያለውን firebaseConfig ባዶ ቦታዎች
   በራስህ Firebase project መረጃ መተካት አለብህ።
   እስክትተካው ድረስ Cloud Backup አይሰራም (ደህና ነው፣
   የተቀረው ሲስተም እንደተለመደው ይሰራል)።
========================================== */

const firebaseConfig = {

    apiKey:
        "AIzaSyC4dtmtyFz8KmXZ7llzzBKyc0h2Lx-gYGw",

    authDomain:
        "clinic-system-e020f.firebaseapp.com",

    projectId:
        "clinic-system-e020f",

    storageBucket:
        "clinic-system-e020f.firebasestorage.app",

    messagingSenderId:
        "838211644122",

    appId:
        "1:838211644122:web:640be8a85b260905bb93e3"

};


/* ==========================================
   💾 WHICH localStorage KEYS TO BACK UP
========================================== */

const CLINIC_BACKUP_KEYS = [

    "clinicPatients",

    "clinicDoctors",

    "clinicLaboratoryOrders",

    "clinicRadiologyOrders",

    "clinic_diagnostic_requests",

    "clinic_pharmacy",

    "clinicCustomMedicines",

    "clinicCustomLabTests",

    "clinic_payments",

    "clinic_expenses",

    "clinic_recycle",

    "clinic_notices",

    "clinic_phem_facility",

    "clinic_phem_reports",

    "clinic_security",

    "clinic_activity",

    "clinic_reports"

];


const CLINIC_ID_STORAGE =
    "clinicBackupId";

const LAST_BACKUP_STORAGE =
    "clinicLastBackupTime";


let firebaseReady = false;

let firebaseAuthStarted = false;

let firestoreDb = null;


/* ==========================================
   🔍 IS FIREBASE CONFIGURED?
========================================== */

function isFirebaseConfigured() {

    return (
        firebaseConfig.apiKey &&
        firebaseConfig.apiKey.indexOf("YOUR_") === -1
    );

}


/* ==========================================
   🚀 INIT FIREBASE (lazy, once)
========================================== */

function initFirebaseBackup() {

    if (firebaseReady) {

        return true;

    }

    if (!isFirebaseConfigured()) {

        return false;

    }

    if (typeof firebase === "undefined") {

        return false;

    }

    try {

        firebase.initializeApp(
            firebaseConfig
        );

        firestoreDb =
            firebase.firestore();

        if (
            firebase.auth &&
            !firebaseAuthStarted
        ) {

            firebaseAuthStarted = true;

            firebase.auth()
                .signInAnonymously()
                .catch(
                    function (error) {

                        console.error(
                            "Firebase anonymous auth failed:",
                            error
                        );

                    }
                );

        }

        firebaseReady = true;

        return true;

    } catch (error) {

        console.error(error);

        return false;

    }

}


/* ==========================================
   🆔 CLINIC BACKUP ID
   (ይህ ID ብዙ ስልኮች/መሳሪያዎች ተመሳሳይ
   ውሂብ እንዲጋሩ ያደርጋል)
========================================== */

function getClinicBackupId() {

    let id =
        localStorage.getItem(
            CLINIC_ID_STORAGE
        );

    if (!id) {

        id =
            "CLINIC-" +
            Math.random()
                .toString(36)
                .substring(2, 8)
                .toUpperCase() +
            Date.now()
                .toString(36)
                .toUpperCase();

        localStorage.setItem(
            CLINIC_ID_STORAGE,
            id
        );

    }

    return id;

}


function setClinicBackupId(id) {

    localStorage.setItem(
        CLINIC_ID_STORAGE,
        String(id || "").trim()
    );

}


/* ==========================================
   🕒 LAST BACKUP TIME (display text)
========================================== */

function getLastBackupTimeText() {

    const time =
        localStorage.getItem(
            LAST_BACKUP_STORAGE
        );

    if (!time) {

        return "እስካሁን Backup አልተደረገም";

    }

    return formatEthiopianDateTime(time);

}


/* ==========================================
   📦 COLLECT DATA TO BACK UP
========================================== */

function collectBackupData() {

    const data = {};

    CLINIC_BACKUP_KEYS.forEach(
        function (key) {

            data[key] =
                localStorage.getItem(key) ||
                null;

        }
    );

    return data;

}


/* ==========================================
   🤫 SILENT AUTO-BACKUP
   (ውሂብ ሲቀየር በራሱ ጊዜ ወደ Cloud ይላካል፣
   ምንም alert ወይም ማስታወቂያ አይታይም)
========================================== */

let autoBackupTimer = null;

const AUTO_BACKUP_DEBOUNCE_MS =
    20000;

const AUTO_BACKUP_INTERVAL_MS =
    5 * 60 * 1000;


function scheduleAutoBackup() {

    if (!isFirebaseConfigured()) {

        return;

    }

    if (autoBackupTimer) {

        clearTimeout(autoBackupTimer);

    }

    autoBackupTimer =
        setTimeout(
            function () {

                silentBackupToCloud();

            },
            AUTO_BACKUP_DEBOUNCE_MS
        );

}


async function silentBackupToCloud() {

    if (!initFirebaseBackup()) {

        return;

    }

    const clinicId =
        getClinicBackupId();

    const data =
        collectBackupData();

    try {

        await firestoreDb
            .collection("clinicBackups")
            .doc(clinicId)
            .set({

                data: data,

                updatedAt:
                    new Date().toISOString()

            });

        localStorage.setItem(
            LAST_BACKUP_STORAGE,
            new Date().toISOString()
        );

        const timeDisplay =
            document.getElementById(
                "lastBackupTimeDisplay"
            );

        if (timeDisplay) {

            timeDisplay.textContent =
                getLastBackupTimeText();

        }

    } catch (error) {

        console.error(
            "Auto backup failed:",
            error
        );

    }

}


function startAutoBackupLoop() {

    if (!isFirebaseConfigured()) {

        return;

    }

    silentBackupToCloud();

    setInterval(
        function () {

            silentBackupToCloud();

        },
        AUTO_BACKUP_INTERVAL_MS
    );

    document.addEventListener(
        "visibilitychange",
        function () {

            if (
                document.visibilityState ===
                "hidden"
            ) {

                silentBackupToCloud();

            }

        }
    );

}


/* ==========================================
   ☁️ BACKUP NOW (manual button - shows alerts)
========================================== */

async function backupToCloud() {

    if (!initFirebaseBackup()) {

        alert(
            "❌ Cloud Backup ገና አልተዋቀረም (Firebase project መረጃ አልገባም)፣ ወይም ኢንተርኔት የለም። ገንቢውን ያናግሩ።"
        );

        return;

    }

    const clinicId =
        getClinicBackupId();

    const data =
        collectBackupData();

    try {

        await firestoreDb
            .collection("clinicBackups")
            .doc(clinicId)
            .set({

                data: data,

                updatedAt:
                    new Date().toISOString()

            });

        localStorage.setItem(
            LAST_BACKUP_STORAGE,
            new Date().toISOString()
        );

        alert(

            "✅ ውሂቡ በትክክል ወደ Cloud ተቀምጧል።\n\n" +

            "🆔 Clinic ID: " +
            clinicId +

            "\n\nይህን ID በሌላ መሳሪያ ላይ ተጠቅመው ውሂቡን መልሰው ማምጣት ይችላሉ።"

        );

        if (
            typeof displaySecurity ===
            "function"
        ) {

            displaySecurity();

        }

    } catch (error) {

        alert(
            "❌ ስህተት ተፈጥሯል፦ " +
            error.message
        );

    }

}


/* ==========================================
   📥 RESTORE FROM CLOUD
========================================== */

async function restoreFromCloud(
    inputClinicId
) {

    if (!initFirebaseBackup()) {

        alert(
            "❌ Cloud Backup ገና አልተዋቀረም (Firebase project መረጃ አልገባም)፣ ወይም ኢንተርኔት የለም። ገንቢውን ያናግሩ።"
        );

        return;

    }

    const clinicId =
        String(
            inputClinicId ||
            getClinicBackupId()
        ).trim();

    if (!clinicId) {

        alert(
            "Clinic ID ያስገቡ።"
        );

        return;

    }

    const confirmRestore =
        confirm(

            "⚠️ ማስጠንቀቂያ!\n\n" +

            "ይህ በዚህ ስልክ ላይ ያለውን ውሂብ ሁሉ ይሰርዝና በCloud ላይ በዚህ Clinic ID የተቀመጠውን ውሂብ ይተካዋል።\n\n" +

            "እርግጠኛ ነዎት?"

        );

    if (!confirmRestore) {

        return;

    }

    try {

        const docSnapshot =
            await firestoreDb
                .collection("clinicBackups")
                .doc(clinicId)
                .get();

        if (!docSnapshot.exists) {

            alert(
                "❌ በዚህ Clinic ID ምንም የተቀመጠ ውሂብ አልተገኘም። ID ትክክል መሆኑን ያረጋግጡ።"
            );

            return;

        }

        const backup =
            docSnapshot.data();

        const data =
            backup.data || {};

        CLINIC_BACKUP_KEYS.forEach(
            function (key) {

                if (
                    data[key] !== null &&
                    data[key] !== undefined
                ) {

                    localStorage.setItem(
                        key,
                        data[key]
                    );

                }

            }
        );

        setClinicBackupId(clinicId);

        alert(
            "✅ ውሂቡ ተመልሷል! ገጹ እንደገና ይከፈታል።"
        );

        location.reload();

    } catch (error) {

        alert(
            "❌ ስህተት ተፈጥሯል፦ " +
            error.message
        );

    }

}


/* ==========================================
   🖱️ RESTORE BUTTON HANDLER (reads the input box)
========================================== */

function handleRestoreFromCloud() {

    const input =
        document.getElementById(
            "restoreClinicIdInput"
        );

    const value =
        input
            ? input.value.trim()
            : "";

    restoreFromCloud(
        value || getClinicBackupId()
    );

}