
/* ==========================================
   🔄 FIRESTORE REAL-TIME SYNC ENGINE
   ------------------------------------------
   ይህ ፋይል ውሂቡ በብዙ ስልኮች/ኮምፒውተሮች መካከል በቀጥታ
   (real-time) እንዲጋራ ያደርጋል። እያንዳንዱ ለውጥ
   (ታካሚ ተመዘገበ፣ ክፍያ ተከፈለ፣ የላብ ውጤት ገባ...) ወደ
   Firebase ተልኮ በሌላ ስልክ ላይ ወዲያውኑ ይታያል።

   ማስታወሻ: localStorage አሁንም እንደ "ፈጣን cache"
   (ኢንተርኔት ቢቋረጥ እንኳ ገጹ ባዶ እንዳይሆን) ጥቅም ላይ
   ይውላል፣ ግን Firestore ነው እውነተኛው/ዋናው ምንጭ።
========================================== */

/* ==========================================
   📋 የSync ስብስቦች ዝርዝር
   ------------------------------------------
   collectionName -> {
       storageKey: localStorage key (ለfallback cache)
       getArray: የአሁኑን in-memory array የሚመልስ function
       setArray: አዲስ array ተቀብሎ የሚያስቀምጥ function
       onChange: (optional) array ከተቀየረ በኋላ የሚጠራ function
   }
========================================== */

const FIRESTORE_SYNC_REGISTRY = {};


function registerFirestoreSync(
    collectionName,
    storageKey,
    getArrayFn,
    setArrayFn,
    onChangeFn
) {

    FIRESTORE_SYNC_REGISTRY[collectionName] = {

        storageKey: storageKey,

        getArray: getArrayFn,

        setArray: setArrayFn,

        onChange: onChangeFn || function () {},

        unsubscribe: null

    };

}


/* ==========================================
   🆔 የክሊኒኩ Firestore Path
========================================== */

function getClinicDataCollectionRef(collectionName) {

    if (!firestoreDb) {

        return null;

    }

    const clinicId =
        getClinicBackupId();

    return firestoreDb
        .collection("clinicData")
        .doc(clinicId)
        .collection(collectionName);

}


/* ==========================================
   📤 UPSERT (LOCAL ARRAY → FIRESTORE)
   ------------------------------------------
   ⚠️ ደህንነት: ይህ ፋንክሽን ሁልጊዜ የአሁኑን array ብቻ
   ይጽፋል (ይጨምራል/ያዘምናል) - በ"ይህ ID የለም ስለዚህ
   አጥፋው" ግምት ላይ ተመስርቶ ምንም አያጠፋም። ይህ በጣም
   አስፈላጊ ነው፦ ሁለት መሳሪያዎች በአንድ ጊዜ የተለያዩ
   አዲስ ነገሮች ቢጨምሩ (ለምሳሌ ካርድ ክፍል ታካሚ x
   ሲመዘግብ፣ ካሸር በተመሳሳይ ሰከንድ ሌላ ታካሚ y ላይ
   ቢሰራ) አንዱ የሌላውን ስራ እንዳያጠፋ ለመከላከል ነው።
   እውነተኛ መሰረዝ የሚፈለግ ከሆነ deleteFirestoreDoc()
   በቀጥታ (በተለየ) ይጠራል፣ ከ array diff አይገመትም።
========================================== */

async function syncArrayToFirestore(
    collectionName,
    array
) {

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
            getClinicDataCollectionRef(collectionName);

        if (!collRef) {

            return;

        }

        const batch =
            firestoreDb.batch();

        array.forEach(
            function (item) {

                batch.set(
                    collRef.doc(String(item.id)),
                    item
                );

            }
        );

        await batch.commit();

    } catch (error) {

        console.error(
            "Firestore sync error (" +
            collectionName +
            "):",
            error
        );

    }

}


/* ==========================================
   🗑️ DELETE ONE DOCUMENT (ትክክለኛ/ግልጽ ጥያቄ ብቻ)
   ------------------------------------------
   ይህ የሚጠራው የተለየ record ላይ deliberate deletion
   ተፈጽሞ ከሆነ ብቻ ነው (ለምሳሌ deletePatient) -
   ከ array diff በራስ-ሰር አይገመትም።
========================================== */

async function deleteFirestoreDoc(
    collectionName,
    docId
) {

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
            getClinicDataCollectionRef(collectionName);

        if (!collRef) {

            return;

        }

        await collRef.doc(String(docId)).delete();

    } catch (error) {

        console.error(
            "Firestore delete error (" +
            collectionName +
            "):",
            error
        );

    }

}


/* ==========================================
   💾 SAVE ONE COLLECTION (localStorage + Firestore)
   ------------------------------------------
   registerFirestoreSync ካደረግንለት collection ውስጥ
   አንዱን ለማስቀመጥ ይህን እንጠቀማለን - ሁለቱንም (ፈጣን local
   cache + Firestore) ያዘምናል።
========================================== */

function saveFirestoreCollection(collectionName) {

    const entry =
        FIRESTORE_SYNC_REGISTRY[collectionName];

    if (!entry) {

        return;

    }

    const array =
        entry.getArray();

    localStorage.setItem(
        entry.storageKey,
        JSON.stringify(array)
    );

    syncArrayToFirestore(
        collectionName,
        array
    );

}


/* ==========================================
   👂 START LIVE LISTENERS (ሁሉንም collections)
========================================== */

function startFirestoreSync() {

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

    Object.keys(FIRESTORE_SYNC_REGISTRY).forEach(
        function (collectionName) {

            const entry =
                FIRESTORE_SYNC_REGISTRY[collectionName];

            if (entry.unsubscribe) {

                return;

            }

            const collRef =
                getClinicDataCollectionRef(collectionName);

            if (!collRef) {

                return;

            }

            let isFirstSnapshot =
                true;

            entry.unsubscribe =
                collRef.onSnapshot(
                    function (snapshot) {

                        const items =
                            snapshot.docs.map(
                                function (doc) {

                                    return doc.data();

                                }
                            );

                        /* ==========================================
                           ⚠️ ደህንነት: ይህ የመጀመሪያው snapshot ከሆነ እና
                           Firestore ባዶ ሆኖ ካገኘነው (ገና ማንም ይህን
                           collection ወደ Firestore አልላከውም ማለት
                           ነው)፣ ነገር ግን ይህ መሳሪያ አስቀድሞ የራሱ ውሂብ
                           ካለው (localStorage) - ያንን ውሂብ አናጥፋም!
                           ይልቁን ወደ Firestore እንልካለን (እንዘራለን)።
                        ========================================== */

                        if (
                            isFirstSnapshot &&
                            items.length === 0 &&
                            entry.getArray().length > 0
                        ) {

                            isFirstSnapshot = false;

                            syncArrayToFirestore(
                                collectionName,
                                entry.getArray()
                            );

                            return;

                        }

                        isFirstSnapshot = false;

                        entry.setArray(items);

                        localStorage.setItem(
                            entry.storageKey,
                            JSON.stringify(items)
                        );

                        entry.onChange();

                    },
                    function (error) {

                        console.error(
                            "Firestore listener error (" +
                            collectionName +
                            "):",
                            error
                        );

                    }
                );

        }
    );

}


/* ==========================================
   🛑 STOP LIVE LISTENERS (logout ላይ)
========================================== */

function stopFirestoreSync() {

    Object.keys(FIRESTORE_SYNC_REGISTRY).forEach(
        function (collectionName) {

            const entry =
                FIRESTORE_SYNC_REGISTRY[collectionName];

            if (
                entry.unsubscribe &&
                typeof entry.unsubscribe === "function"
            ) {

                entry.unsubscribe();

                entry.unsubscribe = null;

            }

        }
    );

}


/* ==========================================
   🔁 RE-RENDER CURRENT PAGE (ውሂብ ከሌላ ስልክ ሲመጣ)
========================================== */

function rerenderCurrentPage() {

    const pageId =
        typeof getCurrentVisiblePageId === "function"
            ? getCurrentVisiblePageId()
            : null;

    if (!pageId) {

        return;

    }

    const renderers = {

        dashboard:
            function () {

                if (
                    typeof updateDashboardNotice === "function"
                ) {

                    updateDashboardNotice();

                }

                if (
                    typeof updatePatientCount === "function"
                ) {

                    updatePatientCount();

                }

                if (
                    typeof updateDoctorCount === "function"
                ) {

                    updateDoctorCount();

                }

            },

        patients:
            function () {

                if (
                    typeof displayPatients === "function"
                ) {

                    displayPatients();

                }

            },

        doctors:
            function () {

                if (
                    typeof displayDoctors === "function"
                ) {

                    displayDoctors();

                }

            },

        laboratory:
            function () {

                if (
                    typeof displayLaboratory === "function"
                ) {

                    displayLaboratory();

                }

            },

        radiology:
            function () {

                if (
                    typeof displayRadiology === "function"
                ) {

                    displayRadiology();

                }

            },

        pharmacy:
            function () {

                if (
                    typeof displayPharmacy === "function"
                ) {

                    displayPharmacy();

                }

            },

        payments:
            function () {

                if (
                    typeof displayPayments === "function"
                ) {

                    displayPayments();

                }

            },

        reports:
            function () {

                if (
                    typeof displayReports === "function"
                ) {

                    displayReports();

                }

            },

        security:
            function () {

                if (
                    typeof displaySecurity === "function"
                ) {

                    displaySecurity();

                }

            },

        recycle:
            function () {

                if (
                    typeof displayRecycle === "function"
                ) {

                    displayRecycle();

                }

            }

    };

    if (renderers[pageId]) {

        renderers[pageId]();

    }

}