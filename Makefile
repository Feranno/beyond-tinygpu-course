# Top-level convenience targets.
#   make test                 run every unit test
#   make test-alu             run one unit test
#   make test DATA_BITS=16    run with a different data width
#   make clean
UNITS := alu decoder pc registers lsu

# Extra parameters per unit test (so tests cover more than the defaults)
PARAMS_registers := THREAD_ID=2
TESTS := $(addprefix test-,$(UNITS))

.PHONY: test clean $(TESTS)

test: $(TESTS)

$(TESTS):
	$(MAKE) -C test DUT=$(@:test-%=%) $(if $(DATA_BITS),DATA_BITS=$(DATA_BITS)) PARAMS="$(PARAMS_$(@:test-%=%))"

clean:
	rm -rf test/sim_build test/results.xml test/__pycache__ test/*.vcd test/*.fst
