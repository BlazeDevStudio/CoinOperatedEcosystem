#pragma once

#include "CoinPulseCapture.h"

#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

namespace blaze_coin_quarantine {

static const size_t kMaxLogBytes = 32768;
static const size_t kMaxRecordBytes = 512;

inline uint32_t crc32Update(uint32_t crc, uint8_t value) {
  crc ^= value;
  for (uint8_t bit=0; bit<8; ++bit)
    crc = (crc & 1U) ? ((crc >> 1) ^ 0xEDB88320UL) : (crc >> 1);
  return crc;
}

inline bool validReason(const char *reason) {
  if (reason == nullptr || reason[0] == '\0') return false;
  size_t length=0;
  for (const char *p=reason; *p; ++p) {
    if (++length > 24) return false;
    if (!((*p >= 'A' && *p <= 'Z') || (*p >= '0' && *p <= '9') || *p == '_')) return false;
  }
  return true;
}

template <typename Fs>
bool fingerprintPrefix(Fs &fs, size_t &length, uint32_t &fingerprint) {
  length=0;
  fingerprint=0;
  if (!fs.exists("/coin-pulse-quarantine-v1.log")) return true;
  auto prior=fs.open("/coin-pulse-quarantine-v1.log","r");
  if (!prior) return false;
  length=prior.size();
  if (length > kMaxLogBytes) { prior.close(); return false; }
  uint32_t crc=0xFFFFFFFFUL;
  int last=-1;
  for (size_t i=0; i<length; ++i) {
    const int value=prior.read();
    if (value < 0) { prior.close(); return false; }
    last=value;
    crc=crc32Update(crc,static_cast<uint8_t>(value));
  }
  const bool complete=prior.available()==0;
  prior.close();
  if (!complete || (length > 0 && last != '\n')) return false;
  fingerprint=~crc;
  return true;
}

template <typename Fs>
bool verifyAppend(Fs &fs, size_t before, uint32_t beforeFingerprint,
                  const char *record, size_t length) {
  auto verify=fs.open("/coin-pulse-quarantine-v1.log","r");
  if (!verify) return false;
  const size_t after=verify.size();
  if (after != before + length) { verify.close(); return false; }
  uint32_t crc=0xFFFFFFFFUL;
  for (size_t i=0; i<before; ++i) {
    const int value=verify.read();
    if (value < 0) { verify.close(); return false; }
    crc=crc32Update(crc,static_cast<uint8_t>(value));
  }
  if ((~crc) != beforeFingerprint) { verify.close(); return false; }
  for (size_t i=0; i<length; ++i) {
    const int value=verify.read();
    if (value < 0 || static_cast<uint8_t>(value) != static_cast<uint8_t>(record[i])) {
      verify.close();
      return false;
    }
  }
  const bool complete=verify.available()==0;
  verify.close();
  return complete && length > 0 && record[length-1] == '\n';
}

// This is an uncredited local diagnostic record. It is not a controller receipt,
// replay authority, financial ledger entry, or proof of flash durability.
template <typename Fs>
bool append(Fs &fs, const CoinPulseEvent *events, uint8_t count, bool overflow,
            uint64_t deviceId, const char *reason) {
  if ((count > 0 && events == nullptr) || count > CoinPulseCapture::kMaxPulses ||
      (count == 0 && !overflow) || !validReason(reason)) return false;

  size_t before=0;
  uint32_t beforeFingerprint=0;
  if (!fingerprintPrefix(fs,before,beforeFingerprint)) return false;

  char record[kMaxRecordBytes];
  int used=snprintf(record,sizeof(record),
                    "PHXQ1|OFFSET=%lu|DEVICE=%016llX|COUNT=%u|OVERFLOW=%u|TIMES=",
                    static_cast<unsigned long>(before),
                    static_cast<unsigned long long>(deviceId),
                    static_cast<unsigned int>(count),
                    static_cast<unsigned int>(overflow ? 1 : 0));
  if (used <= 0 || static_cast<size_t>(used) >= sizeof(record)) return false;

  for (uint8_t i=0; i<count; ++i) {
    const int part=snprintf(record+used,sizeof(record)-static_cast<size_t>(used),
                            "%s%lu",i ? "," : "",
                            static_cast<unsigned long>(events[i].atMs));
    if (part <= 0 || static_cast<size_t>(part) >= sizeof(record)-static_cast<size_t>(used)) return false;
    used += part;
  }

  const int tail=snprintf(record+used,sizeof(record)-static_cast<size_t>(used),
                          "|REASON=%s\n",reason);
  if (tail <= 0 || static_cast<size_t>(tail) >= sizeof(record)-static_cast<size_t>(used)) return false;
  used += tail;
  const size_t length=static_cast<size_t>(used);
  if (before > kMaxLogBytes || length > kMaxLogBytes-before) return false;

  auto output=fs.open("/coin-pulse-quarantine-v1.log","a");
  if (!output) return false;
  const size_t written=output.write(reinterpret_cast<const uint8_t *>(record),length);
  output.flush();
  output.close();
  if (written != length) return false;
  return verifyAppend(fs,before,beforeFingerprint,record,length);
}

}  // namespace blaze_coin_quarantine
