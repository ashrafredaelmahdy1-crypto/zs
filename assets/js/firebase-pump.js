// ====================================
// Firebase Pump Control Module
// إدارة المضخة والري
// ====================================

import {
  database,
  ref,
  set,
  update,
  get,
  onValue,
  push
} from './firebase-config.js';

import { getCurrentUserId } from './firebase-auth.js';

// ====================================
// 📍 المسارات المساعدة
// ====================================

function getPumpRef(userId, plotId) {
  return ref(database, `users/${userId}/farms/main/plots/${plotId}/pump`);
}

function getPumpStatusRef(userId, plotId) {
  return ref(database, `users/${userId}/farms/main/plots/${plotId}/pump/status`);
}

function getPumpModeRef(userId, plotId) {
  return ref(database, `users/${userId}/farms/main/plots/${plotId}/pump/mode`);
}

function getPumpControlRef(userId, plotId) {
  return ref(database, `users/${userId}/farms/main/plots/${plotId}/pump/control`);
}

function getPumpEventsRef(userId, plotId) {
  return ref(database, `users/${userId}/farms/main/plots/${plotId}/pump/events`);
}

// ====================================
// 💧 تشغيل المضخة
// ====================================

export async function turnOnPump(plotId) {
  try {
    const userId = getCurrentUserId();
    if (!userId) throw new Error('المستخدم غير مسجل');

    const pumpStatusRef = getPumpStatusRef(userId, plotId);
    const commandRef = getPumpControlRef(userId, plotId);

    // تحديث الحالة
    await set(pumpStatusRef, 'on');

    // إرسال أمر للمضخة
    await set(commandRef, {
      action: 'on',
      timestamp: Date.now(),
      mode: 'manual'
    });

    // تسجيل الحدث
    await recordPumpEvent(plotId, 'start');

    console.log('✓ تم تشغيل المضخة:', plotId);
    return true;
  } catch (error) {
    console.error('❌ خطأ في تشغيل المضخة:', error.message);
    throw error;
  }
}

// ====================================
// 🛑 إيقاف المضخة
// ====================================

export async function turnOffPump(plotId) {
  try {
    const userId = getCurrentUserId();
    if (!userId) throw new Error('المستخدم غير مسجل');

    const pumpStatusRef = getPumpStatusRef(userId, plotId);
    const commandRef = getPumpControlRef(userId, plotId);

    // تحديث الحالة
    await set(pumpStatusRef, 'off');

    // إرسال أمر للمضخة
    await set(commandRef, {
      action: 'off',
      timestamp: Date.now(),
      mode: 'manual'
    });

    // تسجيل الحدث
    await recordPumpEvent(plotId, 'stop');

    console.log('✓ تم إيقاف المضخة:', plotId);
    return true;
  } catch (error) {
    console.error('❌ خطأ في إيقاف المضخة:', error.message);
    throw error;
  }
}

// ====================================
// 🔄 الحصول على حالة المضخة
// ====================================

export async function getPumpStatus(plotId) {
  try {
    const userId = getCurrentUserId();
    if (!userId) throw new Error('المستخدم غير مسجل');

    const pumpRef = getPumpRef(userId, plotId);
    const snapshot = await get(pumpRef);

    if (snapshot.exists()) {
      return snapshot.val();
    }
    return { mode: 'manual', status: 'off' };
  } catch (error) {
    console.error('❌ خطأ في قراءة حالة المضخة:', error.message);
    return { mode: 'manual', status: 'off' };
  }
}

// ====================================
// 📡 الاستماع لحالة المضخة في الوقت الفعلي
// ====================================

export function listenToPumpStatus(plotId, callback) {
  try {
    const userId = getCurrentUserId();
    if (!userId) throw new Error('المستخدم غير مسجل');

    const pumpRef = getPumpRef(userId, plotId);

    const unsubscribe = onValue(pumpRef, (snapshot) => {
      if (snapshot.exists()) {
        console.log('📡 تحديث حالة المضخة:', plotId);
        callback(snapshot.val());
      }
    });

    return unsubscribe;
  } catch (error) {
    console.error('❌ خطأ في الاستماع للمضخة:', error.message);
    return () => {};
  }
}

// ====================================
// 🔀 تعيين نمط الري (يدوي/تلقائي)
// ====================================

export async function setIrrigationMode(plotId, mode) {
  try {
    const userId = getCurrentUserId();
    if (!userId) throw new Error('المستخدم غير مسجل');

    if (!['manual', 'auto'].includes(mode)) {
      throw new Error('النمط يجب أن يكون "manual" أو "auto"');
    }

    const modeRef = getPumpModeRef(userId, plotId);
    await set(modeRef, mode);

    console.log('✓ تم تعيين نمط الري:', mode);
    return true;
  } catch (error) {
    console.error('❌ خطأ في تعيين نمط الري:', error.message);
    throw error;
  }
}

// ====================================
// 📋 تسجيل حدث المضخة
// ====================================

export async function recordPumpEvent(plotId, eventType, duration = null) {
  try {
    const userId = getCurrentUserId();
    if (!userId) throw new Error('المستخدم غير مسجل');

    const eventsRef = getPumpEventsRef(userId, plotId);
    const eventId = Date.now();

    const eventData = {
      id: eventId,
      type: eventType, // 'start' أو 'stop'
      timestamp: Date.now()
    };

    if (duration) {
      eventData.duration = duration;
    }

    await set(ref(database, `${eventsRef.path}/${eventId}`), eventData);

    console.log('✓ تم تسجيل حدث المضخة:', eventType);
    return eventId;
  } catch (error) {
    console.error('❌ خطأ في تسجيل حدث المضخة:', error.message);
    throw error;
  }
}

// ====================================
// 📖 الحصول على أحداث المضخة
// ====================================

export async function getPumpEvents(plotId, limit = 50) {
  try {
    const userId = getCurrentUserId();
    if (!userId) throw new Error('المستخدم غير مسجل');

    const eventsRef = getPumpEventsRef(userId, plotId);
    const snapshot = await get(eventsRef);

    if (snapshot.exists()) {
      const events = snapshot.val();
      const eventArray = Object.values(events)
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, limit);

      return eventArray;
    }
    return [];
  } catch (error) {
    console.error('❌ خطأ في قراءة أحداث المضخة:', error.message);
    return [];
  }
}

// ====================================
// 📊 إحصائيات المضخة (الاستهلاك المائي)
// ====================================

export async function getPumpStatistics(plotId) {
  try {
    const events = await getPumpEvents(plotId, 1000);
    
    let totalRunTime = 0;
    let eventCount = 0;
    const today = new Date().toDateString();

    events.forEach((event) => {
      if (event.duration) {
        totalRunTime += event.duration;
        eventCount++;
      }
    });

    const estimatedWaterUsage = totalRunTime * 0.1; // 0.1 لتر/ثانية (قابل للتعديل)

    return {
      totalRunTime,
      eventCount,
      estimatedWaterUsage: estimatedWaterUsage.toFixed(2),
      averageRunTime: eventCount > 0 ? (totalRunTime / eventCount).toFixed(2) : 0
    };
  } catch (error) {
    console.error('❌ خطأ في حساب إحصائيات المضخة:', error.message);
    return {
      totalRunTime: 0,
      eventCount: 0,
      estimatedWaterUsage: '0',
      averageRunTime: 0
    };
  }
}

// ====================================
// 🔔 الاستماع لأحداث المضخة
// ====================================

export function listenToPumpEvents(plotId, callback) {
  try {
    const userId = getCurrentUserId();
    if (!userId) throw new Error('المستخدم غير مسجل');

    const eventsRef = getPumpEventsRef(userId, plotId);

    const unsubscribe = onValue(eventsRef, (snapshot) => {
      if (snapshot.exists()) {
        const events = Object.values(snapshot.val())
          .sort((a, b) => b.timestamp - a.timestamp);
        console.log('📡 تحديث أحداث المضخة:', plotId);
        callback(events);
      } else {
        callback([]);
      }
    });

    return unsubscribe;
  } catch (error) {
    console.error('❌ خطأ في الاستماع لأحداث المضخة:', error.message);
    return () => {};
  }
}

console.log('✓ Firebase Pump Module Loaded');
