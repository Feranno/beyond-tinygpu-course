# Top-level convenience targets.
#   make test                 run every unit test
#   make test-alu             run one unit test
#   make test-registers TEST=test_reset_values   run only matching tests
#   make test DATA_BITS=16    run with a different data width
#   make solutions            run every unit test against solutions/rtl
#   make clean
#   make playground           open the SV Playground in your browser
UNITS := alu decoder pc dcr fetcher mem_controller registers lsu scheduler dispatcher core gpu

# Extra parameters per unit test (so tests cover more than the defaults)
PARAMS_registers := THREAD_ID=2
PARAMS_mem_controller := NUM_CONSUMERS=4 NUM_CHANNELS=2
TESTS := $(addprefix test-,$(UNITS))

.PHONY: test solutions clean playground $(TESTS)

test: $(TESTS)

$(TESTS):
	$(MAKE) -C test DUT=$(@:test-%=%) $(if $(DATA_BITS),DATA_BITS=$(DATA_BITS)) PARAMS="$(PARAMS_$(@:test-%=%))" $(if $(TEST),TEST="$(TEST)") $(if $(RTL),RTL="$(RTL)")

solutions:
	$(MAKE) test RTL=$(CURDIR)/solutions/rtl

clean:
	rm -rf test/sim_build test/results.xml test/__pycache__ test/*.vcd test/*.fst

# Uses .venv's Python if there is one (that's where cocotb is installed).
playground:
	@if [ -x .venv/bin/python ]; then .venv/bin/python playground/server.py; else python3 playground/server.py; fi
