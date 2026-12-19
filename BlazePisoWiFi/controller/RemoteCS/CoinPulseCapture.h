#pragma once

#include <Arduino.h>
#include <stdint.h>

#if defined(ESP32)
#include "esp_attr.h"
#include "freertos/FreeRTOS.h"
#define BLAZE_COIN_CAPTURE_ISR_ATTR IRAM_ATTR
#elif defined(ESP8266)
#define BLAZE_COIN_CAPTURE_ISR_ATTR ICACHE_RAM_ATTR
#else
#error "CoinPulseCapture supports only ESP8266 and ESP32 targets"
#endif

struct CoinPulseEvent {
  uint32_t atMs;
};

// Fixed-capacity ISR-to-loop handoff. Each accepted edge keeps its own
// wrap-safe millisecond timestamp so loop-side grouping cannot collapse bursts.
// ISR work is limited to debounce and bounded memory publication.
class CoinPulseCapture {
 public:
  enum { kMaxPulses = 20 };

  static bool isSupportedCoinPin(int pin) {
    // INPUT_PULLUP coin input; reserve ROM straps, UART0, flash pins and GPIO16.
    return pin >= 0 && pin <= 16 &&
           !(pin >= 6 && pin <= 11) &&
           pin != 0 && pin != 1 && pin != 2 && pin != 3 && pin != 15 && pin != 16;
  }


  CoinPulseCapture()
      : _count(0),
        _overflow(false),
        _overflowEpoch(0),
        _lastAcceptedMs(0),
        _hasLastAccepted(false),
        _attached(false) {}

  bool begin(int pin, int edgeMode, void (*handler)()) {
    // One-shot per object: a second begin must not detach or reset queued edges.
    if (_attached) return false;
    if (!isSupportedCoinPin(pin) || handler == nullptr) return false;
    const int interrupt = digitalPinToInterrupt(pin);
    if (interrupt < 0) return false;
    _count = 0;
    _overflow = false;
    _overflowEpoch = 0;
    _lastAcceptedMs = 0;
    _hasLastAccepted = false;
    attachInterrupt(interrupt, handler, edgeMode);
    _attached = true;
    return true;
  }

  void BLAZE_COIN_CAPTURE_ISR_ATTR recordFromIsr(uint32_t nowMs, uint16_t debounceMs) {
#if defined(ESP32)
    portENTER_CRITICAL_ISR(&_mux);
#endif
    if (!_hasLastAccepted || (uint32_t)(nowMs - _lastAcceptedMs) > debounceMs) {
      _lastAcceptedMs = nowMs;
      _hasLastAccepted = true;
      if (_count >= kMaxPulses) {
        _overflow = true;
        ++_overflowEpoch;
      } else {
        _edgeTimes[_count++] = nowMs;
      }
    }
#if defined(ESP32)
    portEXIT_CRITICAL_ISR(&_mux);
#endif
  }


  // Non-destructive snapshot for callers that must persist evidence before
  // removing it from the ISR queue. Events arriving during persistence remain
  // queued after acknowledge().
  bool snapshot(CoinPulseEvent *events, uint8_t capacity, uint8_t *count,
                bool *overflow, uint32_t *overflowEpoch) {
    if (count == nullptr || overflow == nullptr || overflowEpoch == nullptr) return false;
#if defined(ESP32)
    portENTER_CRITICAL(&_mux);
#else
    noInterrupts();
#endif
    const uint8_t available = _count;
    if (available > capacity || (available > 0 && events == nullptr)) {
      *count = 0;
      *overflow = true;
      *overflowEpoch = _overflowEpoch;
#if defined(ESP32)
      portEXIT_CRITICAL(&_mux);
#else
      interrupts();
#endif
      return false;
    }
    for (uint8_t i = 0; i < available; ++i) events[i].atMs = _edgeTimes[i];
    *count = available;
    *overflow = _overflow;
    *overflowEpoch = _overflowEpoch;
#if defined(ESP32)
    portEXIT_CRITICAL(&_mux);
#else
    interrupts();
#endif
    return true;
  }

  // Remove only the snapshotted prefix. New ISR edges remain queued.
  // Clear overflow only if no newer overflow occurred during persistence.
  bool acknowledge(uint8_t count, uint32_t observedOverflowEpoch) {
#if defined(ESP32)
    portENTER_CRITICAL(&_mux);
#else
    noInterrupts();
#endif
    if (count > _count) {
#if defined(ESP32)
      portEXIT_CRITICAL(&_mux);
#else
      interrupts();
#endif
      return false;
    }
    for (uint8_t i = count; i < _count; ++i) _edgeTimes[i - count] = _edgeTimes[i];
    _count = static_cast<uint8_t>(_count - count);
    if (_overflowEpoch == observedOverflowEpoch) _overflow = false;
#if defined(ESP32)
    portEXIT_CRITICAL(&_mux);
#else
    interrupts();
#endif
    return true;
  }

  void drain(CoinPulseEvent *events, uint8_t capacity, uint8_t *count, bool *overflow) {
    if (count == nullptr || overflow == nullptr) return;
#if defined(ESP32)
    portENTER_CRITICAL(&_mux);
#else
    noInterrupts();
#endif
    const uint8_t available = _count;
    // An undersized or null output must not consume events the caller cannot receive.
    if (available > capacity || (available > 0 && events == nullptr)) {
      *count = 0;
      *overflow = true;
    } else {
      const bool failed = _overflow;
      for (uint8_t i = 0; i < available; ++i) {
        events[i].atMs = _edgeTimes[i];
      }
      *count = available;
      *overflow = failed;
      _count = 0;
      _overflow = false;
    }
#if defined(ESP32)
    portEXIT_CRITICAL(&_mux);
#else
    interrupts();
#endif
  }

 private:
  volatile uint8_t _count;
  volatile bool _overflow;
  volatile uint32_t _overflowEpoch;
  volatile uint32_t _lastAcceptedMs;
  volatile bool _hasLastAccepted;
  uint32_t _edgeTimes[kMaxPulses];
  bool _attached;
#if defined(ESP32)
  portMUX_TYPE _mux = portMUX_INITIALIZER_UNLOCKED;
#endif
};
