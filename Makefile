# Top-level convenience targets.
#   make test                 run every unit test
#   make test-alu             run one unit test
#   make test DATA_BITS=16    run with a different data width
#   make clean
UNITS := alu
TESTS := $(addprefix test-,$(UNITS))

.PHONY: test clean $(TESTS)

test: $(TESTS)

$(TESTS):
	$(MAKE) -C test DUT=$(@:test-%=%) $(if $(DATA_BITS),DATA_BITS=$(DATA_BITS))

clean:
	rm -rf test/sim_build test/results.xml test/__pycache__ test/*.vcd test/*.fst
