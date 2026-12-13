            {/* Mobile Bottom Sticky Action Bar */}
            <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-3.5 py-2.5 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-text-primary truncate">
                  {formData.title?.trim() || "New Trip"}
                </p>
                <p className="text-[11px] text-text-muted truncate">
                  {formData.destination?.trim() ? `📍 ${formData.destination}` : "Fill required fields"}
                </p>
              </div>
              <button
                type="button"
                disabled={!isFormValid || isSubmitting}
                onClick={handleSubmit}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                  isFormValid && !isSubmitting
                    ? "bg-primary-600 hover:bg-primary-700 text-white shadow-sm shadow-primary-600/25 active:scale-95 cursor-pointer"
                    : "bg-slate-100 text-text-muted cursor-not-allowed"
                }`}
              >
                {isSubmitting ? "Launching..." : "Launch Trip →"}
              </button>
            </div>
          </div>

          {/* Desktop Sidebar Summary */}
          <div className="hidden lg:block lg:col-span-4 lg:sticky lg:top-[110px] order-last">
            <div className="bg-surface rounded-2xl p-5 shadow-xs border border-slate-200/80 flex flex-col">
              <h3 className="text-[11px] font-bold text-text-muted uppercase tracking-wider mb-4">
                Trip Preview
              </h3>
              
              <div className="space-y-3.5 mb-5">
                <div className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4 text-primary-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">Destination</p>
                    <p className={`text-sm ${formData.destination?.trim() ? "text-text-primary font-bold" : "text-slate-300 font-medium"}`}>
                      {formData.destination?.trim() ? formData.destination : "Add destination"}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">Dates</p>
                    <p className={`text-sm ${formData.startDate && formData.endDate ? "text-text-primary font-bold" : "text-slate-300 font-medium"}`}>
                      {formData.startDate && formData.endDate ? `${moment(formData.startDate).format('MMM D')}–${moment(formData.endDate).format('MMM D')}` : "Add dates"}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-brand-50 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 text-brand" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">Group</p>
                    <p className="text-sm font-bold text-text-primary">Up to {formData.maxMembers} travelers</p>
                    <p className="text-[11px] text-text-muted">{formData.category} · {!formData.isPrivate ? "Open Group" : "Approval Required"}</p>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-xs font-bold text-text-primary mb-2">Checklist</h4>
                <ul className="space-y-1.5 text-xs">
                  <li className={`flex items-center gap-2 ${formData.title?.trim() ? "text-emerald-600 font-semibold" : "text-text-muted"}`}>
                    {formData.title?.trim() ? <Check className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />} Trip title
                  </li>
                  <li className={`flex items-center gap-2 ${formData.destination?.trim() ? "text-emerald-600 font-semibold" : "text-text-muted"}`}>
                    {formData.destination?.trim() ? <Check className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />} Destination
                  </li>
                  <li className={`flex items-center gap-2 ${formData.startDate && formData.endDate && formData.startDate <= formData.endDate ? "text-emerald-600 font-semibold" : "text-text-muted"}`}>
                    {formData.startDate && formData.endDate && formData.startDate <= formData.endDate ? <Check className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />} Dates
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </form>
      </main>

      {showVerificationModal && (
        <VerificationRequiredModal
          isOpen={showVerificationModal}
          onClose={() => setShowVerificationModal(false)}
          actionName="Host Trips"
          verificationStatus={user?.verificationStatus || "unverified"}
          rejectionReason={user?.verificationNote || ""}
        />
      )}
    </div>
  );
};

export default CreateBuddyTrip;
