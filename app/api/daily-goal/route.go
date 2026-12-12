// Public, stateless planning calculator. Never reads or changes a manuscript.
package route

import (
	"encoding/json"
	"io"
	"math"
	"net/http"
)

func POST(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	fail := func() { w.WriteHeader(http.StatusBadRequest); _, _ = w.Write([]byte(`{"error":"INVALID_INPUT"}`)) }
	var input struct {
		Target                 *float64 `json:"target"`
		CurrentWords           *float64 `json:"currentWords"`
		RemainingScheduledDays *float64 `json:"remainingScheduledDays"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil {
		fail()
		return
	}
	var extra any
	if decoder.Decode(&extra) != io.EOF {
		fail()
		return
	}
	for _, value := range []*float64{input.Target, input.CurrentWords, input.RemainingScheduledDays} {
		if value == nil || *value < 0 || *value > 9007199254740991 || math.Trunc(*value) != *value {
			fail()
			return
		}
	}
	remaining := math.Max(0, *input.Target-*input.CurrentWords)
	var perDay *float64
	needsSchedule := remaining > 0 && *input.RemainingScheduledDays == 0
	if !needsSchedule {
		value := float64(0)
		if remaining > 0 {
			value = math.Ceil(remaining / *input.RemainingScheduledDays)
		}
		perDay = &value
	}
	_ = json.NewEncoder(w).Encode(struct {
		RemainingWords float64  `json:"remainingWords"`
		WordsPerDay    *float64 `json:"wordsPerDay"`
		NeedsSchedule  bool     `json:"needsSchedule"`
	}{remaining, perDay, needsSchedule})
}
