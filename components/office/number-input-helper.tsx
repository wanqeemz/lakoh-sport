"use client";
// PEMBANTU INPUT NOMBOR (office): bila admin klik kotak nombor yang berisi 0, 0 itu hilang
// supaya terus boleh taip; nombor lain dipilih semua supaya taipan menggantikannya.

import { useEffect } from "react";

// Kotak yang dikira "kotak nombor": type="number" atau inputMode numeric/decimal.
function isNumberInput(target: EventTarget | null): target is HTMLInputElement {
  return (
    target instanceof HTMLInputElement &&
    !target.readOnly &&
    !target.disabled &&
    (target.type === "number" || target.inputMode === "numeric" || target.inputMode === "decimal")
  );
}

// Tukar nilai seperti ditaip pengguna, supaya React / react-hook-form nampak perubahan itu.
function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const ZERO = /^0+(\.0+)?$/;

export function NumberInputHelper() {
  useEffect(() => {
    // Nilai 0 asal bagi kotak yang sedang dikosongkan (untuk dipulihkan jika dibiar kosong).
    const cleared = new WeakMap<HTMLInputElement, string>();
    let selectOnMouseUp: HTMLInputElement | null = null;

    // Klik masuk kotak: kosongkan 0, atau pilih semua nombor lain.
    function onFocusIn(event: FocusEvent) {
      const input = event.target;
      if (!isNumberInput(input)) return;
      if (ZERO.test(input.value)) {
        cleared.set(input, input.value);
        setInputValue(input, "");
      } else if (input.value !== "") {
        input.select();
        selectOnMouseUp = input;
      }
    }

    // Klik tetikus biasanya membatalkan pilihan; kekalkan pilihan pada klik pertama sahaja.
    function onMouseUp(event: MouseEvent) {
      if (selectOnMouseUp && event.target === selectOnMouseUp) {
        event.preventDefault();
        selectOnMouseUp.select();
      }
      selectOnMouseUp = null;
    }

    // Keluar dari kotak tanpa menaip apa-apa: letak semula 0 asal.
    function onFocusOut(event: FocusEvent) {
      const input = event.target;
      if (!(input instanceof HTMLInputElement)) return;
      const original = cleared.get(input);
      cleared.delete(input);
      if (original !== undefined && input.value === "") setInputValue(input, original);
    }

    // Elak nombor berubah tanpa sengaja bila admin skrol halaman dengan tetikus.
    function onWheel(event: WheelEvent) {
      const input = event.target;
      if (input instanceof HTMLInputElement && input.type === "number" && document.activeElement === input) input.blur();
    }

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("wheel", onWheel);
    };
  }, []);

  return null;
}
