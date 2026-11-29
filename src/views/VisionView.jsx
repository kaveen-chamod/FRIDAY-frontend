import React from "react";
import ObjectScanner from "../components/ObjectScanner.jsx";

export default function VisionView({
  auth,
  onNavigate,
  onModelScanned
}) {
  return (
    <div className="w-full h-full flex flex-col max-w-7xl mx-auto">
      <ObjectScanner
        auth={auth}
        onClose={() => onNavigate("dashboard")}
        onReconstructionComplete={(result) => {
          onModelScanned?.(result);
          onNavigate("hologram");
        }}
      />
    </div>
  );
}

