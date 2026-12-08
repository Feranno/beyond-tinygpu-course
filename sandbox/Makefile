# One step sandbox. The playground runs this for you; from a terminal:
#   make -C sandbox sim TASK=alu TESTS=alu_1,alu_2
# TASK is your file (alu.sv), TESTS the parts to check.
# SRC=solutions checks the worked solution instead of your file.
SIM ?= icarus
TOPLEVEL_LANG = verilog
COMPILE_ARGS += -g2012
export PYTHONPATH := $(CURDIR)/tests:$(PYTHONPATH)

SRC ?= .

# USES: finished modules your file builds on. The tapeout step wraps the whole GPU from solutions/rtl
# (package first); point USES at your own files instead if you like.
GPU = solutions/rtl/gpu_pkg.sv $(filter-out solutions/rtl/gpu_pkg.sv,$(patsubst ../%,%,$(sort $(wildcard ../solutions/rtl/*.sv))))
ifeq ($(TASK),tt_um_beyond_tinygpu)
USES ?= $(GPU)
endif

ifdef TASK
VERILOG_SOURCES     = $(addprefix $(abspath ..)/,$(USES)) $(abspath $(SRC))/$(TASK).sv
COCOTB_TOPLEVEL     = $(TASK)
COCOTB_TEST_MODULES = $(TESTS)
SIM_BUILD           = sim_build/$(notdir $(abspath $(SRC)))-$(TASK)
include $(shell cocotb-config --makefiles)/Makefile.sim
endif

solutions:
	$(MAKE) --no-print-directory sim SRC=solutions TASK=alu TESTS=alu_1,alu_2,alu_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=registers TESTS=registers_1,registers_2,registers_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=decoder TESTS=decoder_1,decoder_2,decoder_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=tt_um_beyond_tinygpu TESTS=tapeout_1,tapeout_2,tapeout_3


.PHONY: solutions

clean::
	rm -rf sim_build results.xml tests/__pycache__
