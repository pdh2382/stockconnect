"use client";

import { useState } from "react";
import PartPicker from "./PartPicker";
import InventoryDetailsForm, { type Part } from "./InventoryDetailsForm";

export default function InventoryRegistrationForm() {
  const [selection, setSelection] = useState<Part | null | undefined>();
  if (selection === undefined) return <PartPicker select={setSelection} create={()=>setSelection(null)} />;
  return <InventoryDetailsForm part={selection} onBack={()=>setSelection(undefined)} />;
}
