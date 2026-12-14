                          {errors.repeatPassword}
                        </span>
                      </motion.div>}

                  </AnimatePresence>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-start gap-3">
                  <div className="relative flex items-center pt-1">
                    <input
                    type="checkbox"
                    id="acceptedPolicies"
                    aria-invalid={!!errors.acceptedPolicies}
                    aria-describedby={errors.acceptedPolicies ? "acceptedPolicies-error" : undefined}
                    checked={formData.acceptedPolicies}
                    onChange={handleChange}
                    className="w-4 h-4 rounded bg-slate-50 border-slate-200 text-brand-500 focus:ring-brand-500 focus:ring-offset-white transition-all cursor-pointer" />

                  </div>
                  <label
                  htmlFor="acceptedPolicies"
                  className="text-[11px] font-medium text-text-secondary leading-relaxed cursor-pointer select-none">

                    I have read and agree to the{" "}
                    <Link
                    to="/terms"
                    target="_blank"
                    className="text-brand-500 hover:text-brand hover:underline">

                      Terms and Conditions
                    </Link>{" "}
                    and{" "}
                    <Link
                    to="/privacy-policy"
                    target="_blank"
                    className="text-brand-500 hover:text-brand hover:underline">

                      Privacy Policy
                    </Link>
                    .
                  </label>
                </div>
                <AnimatePresence>
                  {errors.acceptedPolicies &&
                  <motion.div
                  id="acceptedPolicies-error"
                  role="alert"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-center gap-1.5 mt-1 ml-1 text-red-500">

                      <AlertCircle className="w-3 h-3" />
                      <span className="text-[10px] font-bold">
                        {errors.acceptedPolicies}
                      </span>
                    </motion.div>}

                </AnimatePresence>
              </div>

              {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
              <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={loading}
              type="submit"
              className="w-full py-2 bg-brand text-white font-black rounded-xl transition-all duration-300 shadow-[0_4px_14px_rgba(2,132,199,0.3)] hover:shadow-[0_6px_20px_rgba(2,132,199,0.4)] flex items-center justify-center gap-3 hover:bg-brand disabled:opacity-70 disabled:cursor-not-allowed group mt-4 overflow-hidden relative">

                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:animate-[shimmer_1.5s_infinite]" />
                {loading ?
                <Spinner className="h-5 w-5 border-white" containerClass="" /> :

                <>
                    <span className="uppercase tracking-widest text-xs relative z-10">
                      Create account
                    </span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform relative z-10" />
                  </>}

              </motion.button>
            </fieldset>
            </form>

            <div className="mt-2 pt-2 border-t border-slate-100 flex flex-col items-center gap-3">
              <p className="text-center text-[11px] font-bold text-text-muted">
                Already known?
                <Link
                to="/login"
                className="ml-2 text-brand font-black hover:text-brand-dark transition-colors hover:underline underline-offset-4 decoration-2">

                  Sign In
                </Link>
              </p>
              <Link
              to="/"
              className="inline-flex items-center gap-2 text-text-muted hover:text-text-secondary font-black text-[9px] uppercase tracking-[0.4em] transition-colors group">

                <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                Portal Exit
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </div>);

};

export default Register;
