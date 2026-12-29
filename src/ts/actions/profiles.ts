function promptForProfile() {
  showPrompt("New profile name", "", (name) =>
    addProfile(name || `Profile ${profiles.length + 1}`),
  );
}

function setupProfileActions() {
  on($("leaveDemo"), "click", leaveDemo);
  on($("profileSelect"), "change", (e) =>
    switchProfile(e.target.value, { showFeedback: true }),
  );
  const renameProfileHandler = () => {
    showPrompt("Edit profile name", activeProfile?.name || "", (name) =>
      renameActiveProfile(name),
    );
  };
  const deleteProfileHandler = () => {
    if (profiles.length <= 1) {
      showAlert("At least one profile is required.");
      return;
    }
    showConfirm(`Delete profile "${activeProfile?.name || ""}"?`, () =>
      deleteActiveProfile(),
    );
  };
  ["addProfileBtn", "addProfileBtnMobile"].forEach((id) => {
    const el = $(id);
    if (el) on(el, "click", promptForProfile);
  });
  ["renameProfileBtn", "renameProfileBtnMobile"].forEach((id) => {
    const el = $(id);
    if (el) on(el, "click", renameProfileHandler);
  });
  ["deleteProfileBtn", "deleteProfileBtnMobile"].forEach((id) => {
    const el = $(id);
    if (el) on(el, "click", deleteProfileHandler);
  });
}
