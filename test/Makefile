# cocotb + Icarus Verilog runner for unit tests.
#   make -C test DUT=alu                 # run test/test_alu.py against rtl/alu.sv
#   make -C test DUT=alu DATA_BITS=16    # same test, different width
#   make -C test DUT=registers PARAMS="THREAD_ID=2"
#   make -C test DUT=registers TEST=test_reset_values   # run only matching tests
SIM          ?= icarus
TOPLEVEL_LANG = verilog
DUT          ?= alu

RTL_DIR := $(abspath ../rtl)
# Package first, then every other module (later modules instantiate earlier ones).
VERILOG_SOURCES = $(RTL_DIR)/gpu_pkg.sv $(filter-out $(RTL_DIR)/gpu_pkg.sv,$(wildcard $(RTL_DIR)/*.sv))

COCOTB_TOPLEVEL     = $(DUT)
COCOTB_TEST_MODULES = test_$(DUT)
SIM_BUILD           = sim_build/$(DUT)

COMPILE_ARGS += -g2012
COMPILE_ARGS += $(foreach p,$(PARAMS),-P$(DUT).$(p))
ifdef DATA_BITS
COMPILE_ARGS += -P$(DUT).DATA_BITS=$(DATA_BITS)
endif

# Run only the tests whose names match TEST (a regular expression).
ifdef TEST
export COCOTB_TEST_FILTER := $(TEST)
endif

include $(shell cocotb-config --makefiles)/Makefile.sim
